"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal, reverseJournal } from "@/lib/journal";
import { akrualKomisiReceipt, batalkanKomisiUntukReceipt } from "@/lib/komisi";
import { canTransition, INVOICE_TRANSITIONS, RECEIPT_TRANSITIONS, REFUND_TRANSITIONS } from "@/lib/state";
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
    const receipt = await tx.receipt.create({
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

// ===== Refund dana penuh (Batch 3, ADR-010) =====
// Ajukan refund atas receipt terekonsiliasi — dana dikembalikan di rekening eksternal,
// sistem hanya mencatat bukti & jurnal (bukan penampungan dana).
export async function ajukanRefund(formData: FormData) {
  const user = await requireUser("keuangan");
  const receiptId = Number(formData.get("receiptId"));
  const reason = String(formData.get("alasan") ?? "").trim();
  const channel = String(formData.get("channel") ?? "transfer_bca");
  const ref = String(formData.get("providerRef") ?? "").trim() || null;

  if (!reason) redirect("/app/keuangan?err=refund_alasan");

  const r = await db.receipt.findUnique({ where: { id: receiptId }, include: { booking: true, allocations: true } });
  if (!r || r.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (r.verificationStatus !== "reconciled") redirect("/app/keuangan?err=refund_status");

  const sudahAdaRefund = await db.refund.findFirst({
    where: { tenantId: user.tenantId, receiptId: r.id, status: { in: ["pending", "processed"] } },
  });
  if (sudahAdaRefund) redirect("/app/keuangan?err=refund_ada");

  const number = await nextNumber(db, user.tenantId, "Refund", "RFD", 4);

  await db.$transaction(async (tx) => {
    await tx.refund.create({
      data: {
        tenantId: user.tenantId,
        bookingId: r.bookingId,
        receiptId: r.id,
        number,
        amount: r.amount,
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
        title: `Permintaan refund ${number}`,
        body: `Refund ${number} atas penerimaan ${r.number} sebesar Rp ${r.amount.toLocaleString("id-ID")} diajukan oleh ${user.name} — menunggu persetujuan/proses finance.`,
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
      summary: `Refund ${number} diajukan atas receipt ${r.number} — Rp ${r.amount.toLocaleString("id-ID")} (${reason})`,
      meta: { receipt: r.number, amount: r.amount, channel, ref },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: number,
      eventType: "RefundRequested",
      payload: { refund: number, receipt: r.number, amount: r.amount },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/komisi");
}

// Proses refund: tarik alokasi, balik jurnal kas, hitung ulang invoice, batalkan komisi — atomik.
export async function prosesRefund(formData: FormData) {
  const user = await requireUser("keuangan");
  const refundId = Number(formData.get("refundId"));

  const rf = await db.refund.findUnique({ where: { id: refundId }, include: { receipt: { include: { allocations: true } }, booking: true } });
  if (!rf || rf.tenantId !== user.tenantId) redirect("/app/keuangan?err=tidak_ditemukan");
  if (!canTransition(REFUND_TRANSITIONS, rf.status, "processed")) redirect("/app/keuangan?err=transisi");

  const r = rf.receipt;
  if (r.verificationStatus !== "reconciled") redirect("/app/keuangan?err=refund_status");

  await db.$transaction(async (tx) => {
    // 1) Tarik alokasi + status receipt menjadi reversed
    await tx.allocation.deleteMany({ where: { receiptId: r.id } });
    await tx.receipt.update({
      where: { id: r.id },
      data: { verificationStatus: "reversed", verifiedAt: new Date(), note: rf.reason },
    });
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
    // 3) Jurnal refund (ADR-010): pembalik jurnal kas receipt — DR Piutang|Pendapatan / CR Kas
    const jrn = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Refund dana penuh ${rf.number} — receipt ${r.number} (booking ${rf.booking.code})`,
      source: "REFUND",
      refType: "Refund",
      refId: rf.number,
      entryDate: new Date(),
      lines: [
        { accountCode: r.invoiceId ? "1-1300" : "4-4100", debit: rf.amount },
        { accountCode: "1-1000", credit: rf.amount },
      ],
    });
    // 4) Komisi terkait dibatalkan + entry pembalik
    await batalkanKomisiUntukReceipt(
      { db: tx, tenantId: user.tenantId, actorName: user.name, actorRole: user.role, memoPrefix: `Refund ${rf.number}` },
      r.id
    );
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
      summary: `Refund ${rf.number} diproses — Rp ${rf.amount.toLocaleString("id-ID")} dikembalikan ke jamaah, jurnal ${jrn} diposting`,
      meta: { receipt: r.number, amount: rf.amount, journal: jrn },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Refund",
      aggregateId: rf.number,
      eventType: "RefundProcessed",
      payload: { refund: rf.number, receipt: r.number, amount: rf.amount, journal: jrn },
    });
  });

  revalidatePath("/app/keuangan");
  revalidatePath("/app/komisi");
  revalidatePath("/app/booking");
  revalidatePath("/app");
}

// Batalkan permintaan refund (belum diproses)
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
  const rows = (await (client as any)[model].findMany({
    where: { tenantId, [field]: { startsWith: `${prefix}-${tahun}-` } },
    select: { [field]: true },
  })) as Array<Record<string, string>>;
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r[field]).split("-").pop() ?? "0", 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${tahun}-${String(max + 1).padStart(pad, "0")}`;
}
