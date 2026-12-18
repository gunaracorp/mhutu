"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal, reverseJournal } from "@/lib/journal";
import { akrualKomisiReceipt, batalkanKomisiUntukReceipt } from "@/lib/komisi";
import { canTransition, INVOICE_TRANSITIONS, RECEIPT_TRANSITIONS, REFUND_TRANSITIONS, ANOMALY_TRANSITIONS } from "@/lib/state";
import { deteksiAnomali, hitungRevaluasi } from "@/lib/keuangan5";
import { canSeeMoney } from "@/lib/auth";
import type { Prisma, PrismaClient } from "@prisma/client";

function parseRupiah(raw: FormDataEntryValue | null): number {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return 0;
  return Math.min(Number(digits), 500_000_000_000);
}

// ===== Catat bukti pembayaran eksternal (bukan penampungan dana!) =====
export async function catatPembayaran(formData: FormData) {
  const user = await requireUser("keuangan");
  const invoiceId = Number(formData.get("invoiceId"));
  const amount = parseRupiah(formData.get("amount"));
  const channel = String(formData.get("channel") ?? "transfer_bca");
  const ref = String(formData.get("providerRef") ?? "").trim() || null;
  const receivedAtRaw = String(formData.get("receivedAt") ?? "");
  const receivedAt = receivedAtRaw ? new Date(receivedAtRaw) : new Date();

  if (amount <= 0) redirect("/app/keuangan?err=amount");

  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { booking: true, receipts: { include: { allocations: true } } } });
  if (!inv || inv.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!["issued", "partially_paid", "overdue"].includes(inv.status)) redirect("/app/keuangan?err=transisi");

  const sudahDialokasikan = inv.receipts
    .filter((r) => r.verificationStatus !== "reversed")
    .reduce((s, r) => s + r.allocations.reduce((s2, a) => s2 + a.amount, 0), 0);
  const sisa = inv.totalAmount - sudahDialokasikan;
  if (sisa <= 0) redirect("/app/keuangan?err=lunas");
  if (amount > sisa) redirect(`/app/keuangan?err=lebih&sisa=${sisa}`);

  const number = await nextNumber(db, user.tenantId, "Receipt", "RCP", 4);

  await db.$transaction(async (tx) => {
    const alokasi = Math.min(amount, sisa);
    await tx.receipt.create({
      data: {
        tenantId: user.tenantId,
        bookingId: inv.bookingId,
        invoiceId: inv.id,
        number,
        channel,
        providerRef: ref,
        amount,
        currency: "IDR",
        receivedAt,
        verificationStatus: "pending_reconciliation",
        allocations: { create: { invoiceId: inv.id, amount: alokasi } },
      },
    });

    const totalAlokasi = sudahDialokasikan + alokasi;
    const statusBaru = totalAlokasi >= inv.totalAmount ? "paid" : "partially_paid";
    await tx.invoice.update({ where: { id: inv.id }, data: { status: statusBaru } });

    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "PAYMENT_RECORDED",
      subjectType: "Receipt",
      subjectId: number,
      summary: `Bukti pembayaran ${number} dicatat ${amount.toLocaleString("id-ID")} untuk ${inv.number} (${channel}) — dialokasikan ${alokasi.toLocaleString("id-ID")}`,
      meta: { invoice: inv.number, amount, alokasi, channel, ref },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Receipt",
      aggregateId: number,
      eventType: "PaymentRecorded",
      payload: { receipt: number, invoice: inv.number, amount: alokasi },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/booking");
  revalidatePath("/app");
}

// ===== Rekonsiliasi / eksepsi / reversal =====
export async function prosesReceipt(formData: FormData) {
  const user = await requireUser("keuangan");
  const receiptId = Number(formData.get("receiptId"));
  const next = String(formData.get("next"));
  const catatan = String(formData.get("catatan") ?? "").trim() || null;

  const r = await db.receipt.findUnique({ where: { id: receiptId }, include: { invoice: true, allocations: true } });
  if (!r || r.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(RECEIPT_TRANSITIONS, r.verificationStatus, next)) redirect("/app/keuangan?err=transisi");

  await db.$transaction(async (tx) => {
    if (next === "reversed") {
      // Hapus alokasi lalu hitung ulang status invoice
      await tx.allocation.deleteMany({ where: { receiptId: r.id } });
      await tx.receipt.update({
        where: { id: r.id },
        data: { verificationStatus: "reversed", verifiedAt: new Date(), note: catatan ?? r.note },
      });
      if (r.invoice) {
        const lain = await tx.allocation.findMany({ where: { invoiceId: r.invoice.id } });
        const total = lain.reduce((s, a) => s + a.amount, 0);
        const status = total >= r.invoice.totalAmount ? "paid" : total > 0 ? "partially_paid" : "issued";
        await tx.invoice.update({ where: { id: r.invoice.id }, data: { status } });
      }
      // Pembalikan jurnal kas (ADR-007): entry asli tidak diubah, diposting entry balik
      await reverseJournal(tx, {
        tenantId: user.tenantId,
        originalRefType: "Receipt",
        originalRefId: r.number,
        memo: `Pembalikan jurnal kas — receipt ${r.number} direversal`,
        entryDate: new Date(),
      });
      // Komisi terkait dibatalkan + entry pembalik (Batch 3, ADR-009)
      await batalkanKomisiUntukReceipt(
        { db: tx, tenantId: user.tenantId, actorName: user.name, actorRole: user.role, memoPrefix: `Reversal receipt ${r.number}` },
        r.id
      );
    } else {
      await tx.receipt.update({
        where: { id: r.id },
        data: { verificationStatus: next, verifiedAt: next === "reconciled" ? new Date() : null, note: catatan ?? r.note },
      });
      if (next === "reconciled") {
        // Posting jurnal kas (ADR-007): DR Kas & Bank / CR Piutang (atau Pendapatan bila tanpa invoice)
        await postJournal(tx, {
          tenantId: user.tenantId,
          memo: `Penerimaan terekonsiliasi ${r.number} — ${r.invoice ? r.invoice.number : "tanpa invoice"}`,
          source: "AUTO_RECEIPT",
          refType: "Receipt",
          refId: r.number,
          entryDate: r.receivedAt,
          lines: [
            { accountCode: "1-1000", debit: r.amount },
            { accountCode: r.invoice ? "1-1300" : "4-4100", credit: r.amount },
          ],
        });
        // Akrual komisi agen (Batch 3, ADR-009) — atomik bersama rekonsiliasi
        const booking = await tx.booking.findUnique({ where: { id: r.bookingId }, select: { id: true, code: true } });
        if (booking) {
          const alokasi = r.allocations.reduce((s, a) => s + a.amount, 0);
          if (alokasi > 0) {
            await akrualKomisiReceipt({
              db: tx,
              tenantId: user.tenantId,
              actorName: user.name,
              actorRole: user.role,
              receipt: { id: r.id, number: r.number, receivedAt: r.receivedAt },
              booking,
              alokasi,
            });
          }
        }
      }
      if (next === "exception") {
        // Notifikasi in-app untuk Finance (scaffold P19)
        await tx.notification.create({
          data: {
            tenantId: user.tenantId,
            role: "FINANCE",
            title: `Eksepsi rekonsiliasi ${r.number}`,
            body: `Penerimaan ${r.number} sebesar Rp ${r.amount.toLocaleString("id-ID")} berstatus eksepsi — referensi bank perlu diperiksa manual.`,
            severity: "danger",
            channel: "inapp",
            refType: "Receipt",
            refId: r.number,
            dedupeKey: `rcpt-exception-${r.number}`,
          },
        });
      }
    }

    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: next === "reconciled" ? "PAYMENT_RECONCILED" : next === "exception" ? "PAYMENT_EXCEPTION" : "RECEIPT_REVERSED",
      subjectType: "Receipt",
      subjectId: r.number,
      summary:
        next === "reconciled" ? `Rekonsiliasi ${r.number} cocok — dana terverifikasi di rekening eksternal`
        : next === "exception" ? `Eksepsi ${r.number}: ${catatan ?? "perlu pemeriksaan manual finance"}`
        : `Reversal ${r.number} — alokasi ditarik, status invoice dihitung ulang`,
      meta: { from: r.verificationStatus, to: next, amount: r.amount, catatan },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Receipt",
      aggregateId: r.number,
      eventType: next === "reconciled" ? "PaymentReconciled" : next === "exception" ? "PaymentExceptionRaised" : "PaymentReversed",
      payload: { receipt: r.number, from: r.verificationStatus, to: next },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/booking");
  revalidatePath("/app");
}

// ===== Void invoice =====
export async function voidInvoice(formData: FormData) {
  const user = await requireUser("keuangan");
  const invoiceId = Number(formData.get("invoiceId"));
  const alasan = String(formData.get("alasan") ?? "").trim() || "(tanpa alasan)";

  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { receipts: true } });
  if (!inv || inv.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(INVOICE_TRANSITIONS, inv.status, "void")) redirect("/app/keuangan?err=transisi");
  if (inv.receipts.some((r) => r.verificationStatus !== "reversed")) redirect("/app/keuangan?err=ada_bukti");

  await db.$transaction(async (tx) => {
    await tx.invoice.update({ where: { id: inv.id }, data: { status: "void" } });
    // Pembalikan jurnal piutang bila invoice sempat diposting (tanpa receipt aktif — dijaga guard di atas)
    await reverseJournal(tx, {
      tenantId: user.tenantId,
      originalRefType: "Invoice",
      originalRefId: inv.number,
      memo: `Pembalikan jurnal — invoice ${inv.number} di-void`,
      entryDate: new Date(),
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "INVOICE_VOIDED",
      subjectType: "Invoice",
      subjectId: inv.number,
      summary: `Invoice ${inv.number} di-void — alasan: ${alasan}`,
      meta: { alasan },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/booking");
}

// ===== Refund dana (Batch 3 ADR-010 + Batch 4 ADR-011) =====
// Ajukan refund atas receipt terekonsiliasi — dana dikembalikan di rekening eksternal,
// sistem hanya mencatat bukti & jurnal (bukan penampungan dana).
// ADR-011 (Batch 4): dapat PENUH atau PARSIAL (multi-cicilan), dengan persetujuan
// multi-level: DIREKTUR (L1) → FINANCE (L2) → FINANCE memproses.
// Sisa refundable = nominal receipt − refund parsial yang sudah diproses.
export async function ajukanRefund(formData: FormData) {
  const user = await requireUser("keuangan");
  const receiptId = Number(formData.get("receiptId"));
  const reason = String(formData.get("alasan") ?? "").trim();
  const channel = String(formData.get("channel") ?? "transfer_bca");
  const ref = String(formData.get("providerRef") ?? "").trim() || null;
  const kind = String(formData.get("kind") ?? "full") === "partial" ? "partial" : "full";
  const cicilanNo = Math.max(1, Number(formData.get("cicilanNo")) || 1);
  const cicilanTotal = Math.max(1, Number(formData.get("cicilanTotal")) || 1);

  if (!reason) redirect("/app/keuangan?err=refund_alasan");

  const r = await db.receipt.findUnique({ where: { id: receiptId }, include: { booking: true, allocations: true } });
  if (!r || r.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (r.verificationStatus !== "reconciled") redirect("/app/keuangan?err=refund_status");

  // Satu refund DALAM PIPELINE per receipt (pending/approved_l1/approved_l2);
  // refund parsial yang sudah processed tidak menghalangi cicilan berikutnya (ADR-011).
  const dalamPipeline = await db.refund.findFirst({
    where: { tenantId: user.tenantId, receiptId: r.id, status: { in: ["pending", "approved_l1", "approved_l2"] } },
  });
  if (dalamPipeline) redirect("/app/keuangan?err=refund_ada");

  const sudahDirefund = await db.refund.findMany({
    where: { tenantId: user.tenantId, receiptId: r.id, status: "processed", kind: "partial" },
  });
  const sisaRefundable = r.amount - sudahDirefund.reduce((s, rf) => s + rf.amount, 0);

  let amount = r.amount;
  if (kind === "partial") {
    amount = parseRupiah(formData.get("amount"));
    if (amount <= 0) redirect("/app/keuangan?err=refund_nominal");
    if (amount > sisaRefundable) redirect(`/app/keuangan?err=refund_lebih&sisa=${sisaRefundable}`);
    if (amount === sisaRefundable && cicilanNo >= cicilanTotal) {
      // cicilan terakhir berjumlah seluruh sisa → setara refund penuh
      amount = sisaRefundable;
    }
  } else {
    if (sisaRefundable !== r.amount) redirect(`/app/keuangan?err=refund_parsial_ada&sisa=${sisaRefundable}`);
  }

  const number = await nextNumber(db, user.tenantId, "Refund", "RFD", 4);

  await db.$transaction(async (tx) => {
    await tx.refund.create({
      data: {
        tenantId: user.tenantId,
        bookingId: r.bookingId,
        receiptId: r.id,
        number,
        kind,
        amount,
        installmentNo: kind === "partial" ? cicilanNo : 1,
        installmentTotal: kind === "partial" ? Math.max(cicilanNo, cicilanTotal) : 1,
        reason,
        channel,
        providerRef: ref,
        status: "pending",
        requestedBy: user.name,
      },
    });
    await tx.notification.create({
      data: {
        tenantId: user.tenantId,
        role: "DIREKTUR",
        title: `Permintaan persetujuan refund ${number}`,
        body: `Refund ${kind === "partial" ? "parsial" : "penuh"} ${number} atas penerimaan ${r.number} sebesar Rp ${amount.toLocaleString("id-ID")} diajukan oleh ${user.name}${kind === "partial" ? ` — cicilan ${cicilanNo}/${Math.max(cicilanNo, cicilanTotal)}` : ""}. Menunggu persetujuan Direktur (L1).`,
        severity: "warning",
        channel: "inapp",
        refType: "Refund",
        refId: number,
        dedupeKey: `refund-pending-${number}`,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "REFUND_REQUESTED",
      subjectType: "Refund",
      subjectId: number,
      summary: `Refund ${kind === "partial" ? "parsial" : "penuh"} ${number} diajukan atas receipt ${r.number} — Rp ${amount.toLocaleString("id-ID")} (${reason})`,
      meta: { receipt: r.number, kind, amount, cicilan: kind === "partial" ? `${cicilanNo}/${Math.max(cicilanNo, cicilanTotal)}` : null, channel, ref },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: number,
      eventType: "RefundRequested",
      payload: { refund: number, receipt: r.number, kind, amount },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/komisi");
}

// Persetujuan Level 1 — khusus DIREKTUR (ADR-011)
export async function setujuiRefundL1(formData: FormData) {
  const user = await requireUser("keuangan");
  const refundId = Number(formData.get("refundId"));
  if (user.role !== "DIREKTUR") redirect("/app/keuangan?err=refund_peran");

  const rf = await db.refund.findUnique({ where: { id: refundId }, include: { receipt: true } });
  if (!rf || rf.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(REFUND_TRANSITIONS, rf.status, "approved_l1")) redirect("/app/keuangan?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.refund.update({
      where: { id: rf.id },
      data: { status: "approved_l1", approvedBy1: user.name, approvedAt1: new Date() },
    });
    await tx.notification.create({
      data: {
        tenantId: user.tenantId,
        role: "FINANCE",
        title: `Refund ${rf.number} disetujui Direktur (L1)`,
        body: `Refund ${rf.kind === "partial" ? "parsial" : "penuh"} Rp ${rf.amount.toLocaleString("id-ID")} atas ${rf.receipt.number} disetujui oleh ${user.name}. Selanjutnya: persetujuan Finance (L2), lalu proses dana.`,
        severity: "info",
        channel: "inapp",
        refType: "Refund",
        refId: rf.number,
        dedupeKey: `refund-l1-${rf.number}`,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "REFUND_APPROVED_L1",
      subjectType: "Refund",
      subjectId: rf.number,
      summary: `Refund ${rf.number} disetujui Level 1 (Direktur) — Rp ${rf.amount.toLocaleString("id-ID")}`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: rf.number,
      eventType: "RefundApprovedL1",
      payload: { refund: rf.number, by: user.name },
    });
  });

  revalidatePath("/app/keuangan");
}

// Persetujuan Level 2 — khusus FINANCE (ADR-011)
export async function setujuiRefundL2(formData: FormData) {
  const user = await requireUser("keuangan");
  const refundId = Number(formData.get("refundId"));
  if (user.role !== "FINANCE") redirect("/app/keuangan?err=refund_peran");

  const rf = await db.refund.findUnique({ where: { id: refundId }, include: { receipt: true } });
  if (!rf || rf.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(REFUND_TRANSITIONS, rf.status, "approved_l2")) redirect("/app/keuangan?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.refund.update({
      where: { id: rf.id },
      data: { status: "approved_l2", approvedBy2: user.name, approvedAt2: new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "REFUND_APPROVED_L2",
      subjectType: "Refund",
      subjectId: rf.number,
      summary: `Refund ${rf.number} disetujui Level 2 (Finance) — siap diproses`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: rf.number,
      eventType: "RefundApprovedL2",
      payload: { refund: rf.number, by: user.name },
    });
  });

  revalidatePath("/app/keuangan");
}

// Proses refund (Level FINANCE setelah L1+L2): tarik alokasi, balik jurnal kas,
// hitung ulang invoice — atomik.
// - kind=full  : seluruh alokasi ditarik, receipt → reversed, komisi terkait DIBATALKAN (ADR-010).
// - kind=partial: alokasi dikurangi sebesar refund, receipt TETAP reconciled,
//                komisi TIDAK dibatalkan — basis akrual tetap (ADR-011).
export async function prosesRefund(formData: FormData) {
  const user = await requireUser("keuangan");
  const refundId = Number(formData.get("refundId"));
  if (user.role !== "FINANCE") redirect("/app/keuangan?err=refund_peran");

  const rf = await db.refund.findUnique({ where: { id: refundId }, include: { receipt: { include: { allocations: true } }, booking: true } });
  if (!rf || rf.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(REFUND_TRANSITIONS, rf.status, "processed")) redirect("/app/keuangan?err=transisi");

  const r = rf.receipt;
  if (r.verificationStatus !== "reconciled") redirect("/app/keuangan?err=refund_status");

  const partial = rf.kind === "partial";
  if (partial) {
    const sisaRefundable = r.amount - (await db.refund.findMany({ where: { tenantId: user.tenantId, receiptId: r.id, status: "processed", kind: "partial" } })).reduce((s, x) => s + x.amount, 0);
    if (rf.amount > sisaRefundable) redirect("/app/keuangan?err=refund_lebih");
  }

  await db.$transaction(async (tx) => {
    if (!partial) {
      // 1) Tarik seluruh alokasi + receipt reversed (ADR-010)
      await tx.allocation.deleteMany({ where: { receiptId: r.id } });
      await tx.receipt.update({
        where: { id: r.id },
        data: { verificationStatus: "reversed", verifiedAt: new Date(), note: rf.reason },
      });
    } else {
      // 1) Kurangi alokasi sebesar nominal refund parsial (receipt tetap reconciled)
      let sisa = rf.amount;
      for (const a of r.allocations.sort((x, y) => y.amount - x.amount)) {
        if (sisa <= 0) break;
        const potong = Math.min(a.amount, sisa);
        if (potong >= a.amount) {
          await tx.allocation.delete({ where: { id: a.id } });
        } else {
          await tx.allocation.update({ where: { id: a.id }, data: { amount: a.amount - potong } });
        }
        sisa -= potong;
      }
    }
    // 2) Hitung ulang status invoice
    if (r.invoiceId) {
      const inv = await tx.invoice.findUnique({ where: { id: r.invoiceId } });
      if (inv) {
        const lain = await tx.allocation.findMany({ where: { invoiceId: inv.id } });
        const total = lain.reduce((s, a) => s + a.amount, 0);
        const status = total >= inv.totalAmount ? "paid" : total > 0 ? "partially_paid" : "issued";
        await tx.invoice.update({ where: { id: inv.id }, data: { status } });
      }
    }
    // 3) Jurnal refund (ADR-010/011): DR Piutang|Pendapatan / CR Kas — hanya nominal refund
    const jrn = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: partial
        ? `Refund parsial ${rf.number} (cicilan ${rf.installmentNo}/${rf.installmentTotal}) — receipt ${r.number} (booking ${rf.booking.code})`
        : `Refund dana penuh ${rf.number} — receipt ${r.number} (booking ${rf.booking.code})`,
      source: "REFUND",
      refType: "Refund",
      refId: rf.number,
      entryDate: new Date(),
      lines: [
        { accountCode: r.invoiceId ? "1-1300" : "4-4100", debit: rf.amount },
        { accountCode: "1-1000", credit: rf.amount },
      ],
    });
    // 4) Komisi: refund penuh membatalkan komisi terkait + entry pembalik;
    //    refund parsial tidak menyentuh komisi (basis akrual tetap).
    if (!partial) {
      await batalkanKomisiUntukReceipt(
        { db: tx, tenantId: user.tenantId, actorName: user.name, actorRole: user.role, memoPrefix: `Refund ${rf.number}` },
        r.id
      );
    }
    // 5) Status refund processed
    await tx.refund.update({
      where: { id: rf.id },
      data: { status: "processed", processedAt: new Date(), journalRef: jrn },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "REFUND_PROCESSED",
      subjectType: "Refund",
      subjectId: rf.number,
      summary: `Refund ${partial ? "parsial" : "penuh"} ${rf.number} diproses — Rp ${rf.amount.toLocaleString("id-ID")} dikembalikan ke jamaah, jurnal ${jrn} diposting${partial ? " · receipt tetap terekonsiliasi, komisi tidak dibatalkan" : ""}`,
      meta: { receipt: r.number, kind: rf.kind, amount: rf.amount, journal: jrn },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: rf.number,
      eventType: "RefundProcessed",
      payload: { refund: rf.number, receipt: r.number, kind: rf.kind, amount: rf.amount, journal: jrn },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/komisi");
  revalidatePath("/app/booking");
  revalidatePath("/app");
}

// Batalkan permintaan refund (sebelum disetujui Finance L2)
export async function batalkanRefund(formData: FormData) {
  const user = await requireUser("keuangan");
  const refundId = Number(formData.get("refundId"));
  const rf = await db.refund.findUnique({ where: { id: refundId } });
  if (!rf || rf.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(REFUND_TRANSITIONS, rf.status, "cancelled")) redirect("/app/keuangan?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: rf.id }, data: { status: "cancelled" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "REFUND_CANCELLED",
      subjectType: "Refund",
      subjectId: rf.number,
      summary: `Permintaan refund ${rf.number} dibatalkan sebelum diproses`,
    });
  });

  revalidatePath("/app/keuangan");
}

// Generator nomor dokumen: suffix maksimum + 1, unique per tenant (constraint DB).
async function nextNumber(
  client: Prisma.TransactionClient | PrismaClient,
  tenantId: number,
  model: "Invoice" | "Receipt" | "Booking" | "Commission" | "Refund",
  prefix: string,
  pad: number
): Promise<string> {
  const tahun = new Date().getFullYear();
  const field = model === "Booking" ? "code" : "number";
  const delegat = (client as unknown as Record<string, { findMany: (args: Record<string, unknown>) => Promise<Array<Record<string, string>>> }>)[model];
  const rows = await delegat.findMany({
    where: { tenantId, [field]: { startsWith: `${prefix}-${tahun}-` } },
    select: { [field]: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r[field]).split("-").pop() ?? "0", 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${tahun}-${String(max + 1).padStart(pad, "0")}`;
}

// ============================================================================
// Batch 5 — F011 revaluasi kurs · F012 anomali · F014 fee settlement
// ============================================================================

// F011 — Jalankan revaluasi eksposur valas atas PO terbuka; posting jurnal berimbang.
// Rugi kurs: DR Beban Selisih Kurs / CR Cadangan Revaluasi Kurs.
// Laba kurs: DR Aset Revaluasi Kurs / CR Pendapatan Selisih Kurs.
export async function jalankanRevaluasi(formData: FormData) {
  const user = await requireUser("keuangan");
  if (!canSeeMoney(user.role)) redirect("/app/keuangan?err=anomali_peran");
  const currency = String(formData.get("currency") ?? "SAR");
  if (!["SAR", "USD"].includes(currency)) redirect("/app/keuangan?err=isi");

  const rateBaru = await db.fxRate.findFirst({
    where: { tenantId: user.tenantId, currency },
    orderBy: [{ asOf: "desc" }, { id: "desc" }],
  });
  if (!rateBaru) redirect("/app/keuangan?err=kurs_kosong");

  const orders = await db.supplierOrder.findMany({
    where: { tenantId: user.tenantId, currency, status: { in: ["dipesan", "dikonfirmasi"] } },
    select: { amount: true, rateToIdr: true, status: true },
  });
  const hitung = hitungRevaluasi(orders.map((o) => ({ currency, amount: o.amount, rateToIdr: o.rateToIdr, status: o.status })), rateBaru.rateToIdr);
  if (!hitung || hitung.gainLossAmount === 0) redirect("/app/keuangan?err=reval_nihil");

  await db.$transaction(async (tx) => {
    const journalNumber = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Revaluasi kurs ${currency}: ${hitung.exposureFx.toLocaleString("id-ID")} ${currency} @ ${hitung.ratePrev} → ${rateBaru.rateToIdr}`,
      source: "MANUAL",
      refType: "RevaluationRun",
      refId: `${currency}-${rateBaru.asOf.toISOString().slice(0, 10)}`,
      lines:
        hitung.gainLossAmount > 0
          ? [
              { accountCode: "5-5300", debit: hitung.gainLossAmount },
              { accountCode: "2-2400", credit: hitung.gainLossAmount },
            ]
          : [
              { accountCode: "1-4500", debit: Math.abs(hitung.gainLossAmount) },
              { accountCode: "4-4200", credit: Math.abs(hitung.gainLossAmount) },
            ],
    });
    const run = await tx.revaluationRun.create({
      data: {
        tenantId: user.tenantId,
        currency,
        asOf: rateBaru.asOf,
        ratePrev: hitung.ratePrev,
        rateNew: rateBaru.rateToIdr,
        exposureFx: hitung.exposureFx,
        gainLossAmount: hitung.gainLossAmount,
        journalNumber,
        createdByName: user.name,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "FX_REVALUATION_RUN",
      subjectType: "RevaluationRun", subjectId: String(run.id),
      summary: `Revaluasi ${currency}: eksposur ${hitung.exposureFx.toLocaleString("id-ID")} ${currency}, kurs ${hitung.ratePrev}→${rateBaru.rateToIdr}, ${hitung.gainLossAmount > 0 ? "rugi" : "laba"} Rp ${Math.abs(hitung.gainLossAmount).toLocaleString("id-ID")} — jurnal ${journalNumber}`,
      meta: { currency, exposureFx: hitung.exposureFx, ratePrev: hitung.ratePrev, rateNew: rateBaru.rateToIdr, gainLoss: hitung.gainLossAmount },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "RevaluationRun", aggregateId: String(run.id),
      eventType: "FX_REVALUATION_RUN", payload: { currency, gainLoss: hitung.gainLossAmount, journalNumber },
    });
  });
  revalidatePath("/app/keuangan");
  redirect("/app/keuangan");
}

// Catat kurs baru (sumber: input manual terdokumentasi pada demo).
export async function catatKurs(formData: FormData) {
  const user = await requireUser("keuangan");
  const currency = String(formData.get("currency") ?? "");
  const rateToIdr = Number(formData.get("rateToIdr") ?? 0) || 0;
  const asOfRaw = String(formData.get("asOf") ?? "");
  if (!["SAR", "USD"].includes(currency) || rateToIdr <= 0) redirect("/app/keuangan?err=isi");

  await db.$transaction(async (tx) => {
    const row = await tx.fxRate.create({
      data: { tenantId: user.tenantId, currency, rateToIdr, asOf: asOfRaw ? new Date(asOfRaw) : new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "FX_RATE_RECORDED",
      subjectType: "FxRate", subjectId: String(row.id),
      summary: `Kurs ${currency}→IDR ${rateToIdr.toLocaleString("id-ID")} per ${row.asOf.toISOString().slice(0, 10)} (sumber manual terdokumentasi)`,
      meta: { currency, rateToIdr },
    });
  });
  revalidatePath("/app/keuangan");
  redirect("/app/keuangan");
}

// F012 — jalankan deteksi anomali deterministik + simpan bendera baru (dedupe).
export async function jalankanAnomali(_formData: FormData) {
  const user = await requireUser("keuangan");
  if (!canSeeMoney(user.role)) redirect("/app/keuangan?err=anomali_peran");

  const cfg = await db.configItem.findFirst({
    where: { tenantId: user.tenantId, key: "batas_anomali_pembayaran" },
    orderBy: { version: "desc" },
  });
  const jendela = cfg ? Number(cfg.value) || 7 : 7;

  const receipts = await db.receipt.findMany({
    where: { tenantId: user.tenantId },
    select: { id: true, number: true, bookingId: true, amount: true, providerRef: true, channel: true, receivedAt: true, verificationStatus: true },
  });
  const hasil = deteksiAnomali(receipts, jendela);
  const existing = await db.anomalyFlag.findMany({ where: { tenantId: user.tenantId }, select: { kind: true, refId: true, status: true } });
  const sudahAda = new Set(existing.filter((f) => f.status !== "diabaikan").map((f) => `${f.kind}|${f.refId}`));

  const baru = hasil.filter((h) => !sudahAda.has(`${h.kind}|${h.refId}`));
  await db.$transaction(async (tx) => {
    for (const h of baru) {
      await tx.anomalyFlag.create({
        data: { tenantId: user.tenantId, kind: h.kind, refType: h.refType, refId: h.refId, detail: h.detail, severity: h.severity },
      });
    }
    if (baru.length > 0) {
      await logAudit(tx, {
        tenantId: user.tenantId,
        actorName: user.name, actorRole: user.role,
        actionCode: "ANOMALY_SCAN",
        subjectType: "AnomalyFlag", subjectId: null,
        summary: `Scan anomali: ${hasil.length} temuan (${baru.length} baru), jendela ${jendela} hari`,
        meta: { total: hasil.length, baru: baru.length, jendela },
      });
    }
  });
  revalidatePath("/app/keuangan");
  redirect("/app/keuangan");
}

// F012 — tinjau/abaikan bendera (keputusan manusia tercatat).
export async function putuskanAnomali(formData: FormData) {
  const user = await requireUser("keuangan");
  const id = Number(formData.get("flagId"));
  const next = String(formData.get("next") ?? "");
  if (!["ditinjau", "diabaikan"].includes(next)) redirect("/app/keuangan?err=transisi");

  const flag = await db.anomalyFlag.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!flag) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!(ANOMALY_TRANSITIONS[flag.status] ?? []).includes(next)) redirect("/app/keuangan?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.anomalyFlag.update({
      where: { id: flag.id },
      data: { status: next, reviewedBy: user.name, reviewedAt: new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "ANOMALY_REVIEWED",
      subjectType: "AnomalyFlag", subjectId: String(flag.id),
      summary: `${flag.kind} (${flag.refId}) → ${next} oleh ${user.name}`,
    });
  });
  revalidatePath("/app/keuangan");
  redirect("/app/keuangan");
}
