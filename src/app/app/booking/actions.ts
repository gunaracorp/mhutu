"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";
import { canTransition } from "@/lib/state";
import { langgananEfektif, awalBulan, bolehBooking } from "@/lib/langganan";
import type { Prisma, PrismaClient } from "@prisma/client";

// ===== Buat booking (reservasi kursi atomik — anti-oversell) =====
export async function buatBooking(formData: FormData) {
  const user = await requireUser("booking");
  const departureId = Number(formData.get("departureId"));
  const leadIdRaw = Number(formData.get("leadId"));
  const agentIdRaw = Number(formData.get("agentId"));
  const discountRaw = String(formData.get("discount") ?? "").replace(/\D/g, "");
  const discount = discountRaw ? Math.min(Number(discountRaw), 500_000_000) : 0;
  const pilgrimIds = [...new Set(formData.getAll("pilgrimIds").map((v) => Number(v)).filter(Boolean))];

  const qs = departureId ? `&departureId=${departureId}` : "";
  if (!departureId || pilgrimIds.length === 0) redirect(`/app/booking/baru?err=jamaah${qs}`);

  const d = await db.departure.findUnique({
    where: { id: departureId },
    include: { package: true },
  });
  if (!d || d.tenantId !== user.tenantId) redirect("/app/booking/baru?err=tidak_ditemukan");
  if (d.status !== "open") redirect(`/app/booking/baru?err=tutup${qs}`);
  if (d.salesCutoffAt && d.salesCutoffAt < new Date()) redirect(`/app/booking/baru?err=cutoff${qs}`);

  // Guard kuota langganan (ADR-044): booking bulan berjalan + permintaan baru
  // tidak boleh melebihi kuota paket aktif tenant. Booking cancelled tidak dihitung.
  const now = new Date();
  const langgananRows = await db.tenantSubscription.findMany({ where: { tenantId: user.tenantId } });
  const aktif = langgananEfektif(
    langgananRows.map((s) => ({
      planCode: s.planCode,
      status: s.status,
      startedAt: s.startedAt,
      periodEndAt: s.periodEndAt,
      endedAt: s.endedAt,
    })),
    now
  );
  if (aktif) {
    const plan = await db.subscriptionPlan.findUnique({ where: { code: aktif.planCode } });
    if (plan) {
      const bookingsBulanIni = await db.booking.count({
        where: { tenantId: user.tenantId, status: { not: "cancelled" }, createdAt: { gte: awalBulan(now) } },
      });
      if (!bolehBooking({ users: 0, bookingsBulanIni, storageMb: 0 }, { maxUsers: plan.maxUsers, maxBookingsPerMonth: plan.maxBookingsPerMonth, maxStorageMb: plan.maxStorageMb }, 1)) {
        redirect(`/app/booking/baru?err=kuota_langganan${qs}`);
      }
    }
  }

  // Cegah jamaah ganda pada keberangkatan yang sama (unique booking-pilgrim pair)
  const sudahAda = await db.bookingPilgrim.findMany({
    where: { pilgrimId: { in: pilgrimIds }, booking: { departureId, status: { not: "cancelled" } } },
    include: { pilgrim: true },
  });
  if (sudahAda.length > 0) {
    redirect(`/app/booking/baru?err=duplikat&nama=${encodeURIComponent(sudahAda.map((x) => x.pilgrim.fullName).join(", "))}${qs}`);
  }

  const n = pilgrimIds.length;
  const gross = d.package.publishedPriceAmount * n;
  const net = Math.max(gross - discount, 0);

  let oversell = false;
  let bookingCode = "";

  await db.$transaction(async (tx) => {
    // Guard atomik: increment hanya bila reserved + n <= capacity
    const upd = await tx.departure.updateMany({
      where: { id: d.id, reserved: { lte: d.capacity - n } },
      data: { reserved: { increment: n } },
    });
    if (upd.count === 0) {
      oversell = true;
      return;
    }
    bookingCode = await nextNumber(tx, user.tenantId, "Booking", "BKG", 3);

    const b = await tx.booking.create({
      data: {
        tenantId: user.tenantId,
        code: bookingCode,
        departureId,
        leadId: leadIdRaw > 0 ? leadIdRaw : null,
        agentId: agentIdRaw > 0 ? agentIdRaw : null,
        status: "draft",
        grossAmount: gross,
        discountAmount: discount,
        netAmount: net,
        createdByUserId: user.id,
        pilgrims: {
          create: pilgrimIds.map((pid) => ({ pilgrimId: pid, priceAmount: Math.round(gross / n) })),
        },
      },
    });

    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "BOOKING_CREATED",
      subjectType: "Booking",
      subjectId: b.code,
      summary: `Booking ${b.code} dibuat (${n} jamaah, ${d.code}) — kursi ${d.reserved}→${d.reserved + n}`,
      meta: { departure: d.code, seats: n, gross, discount, net },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Booking",
      aggregateId: b.code,
      eventType: "BookingReserved",
      payload: { bookingId: b.code, seats: n, departure: d.code },
    });
  }, {
    // Batch 10 (ADR-046) — antrean tulis paralel: SQLite demo menserialisasi seluruh
    // tulisan (file lock), transaksi bisa menunggu > default 5 dtk sebelum giliran guard.
    // Timeout dinaikkan agar antrean selesai dan guard yang menolak (bukan lock death).
    // Produksi MySQL: row lock + innodb_lock_wait_timeout — perilaku guard sama.
    timeout: 90_000,
    maxWait: 20_000,
  });

  if (oversell) redirect(`/app/booking/baru?err=oversell${qs}`);

  revalidatePath("/app/booking");
  revalidatePath(`/app/keberangkatan/${departureId}`);
  revalidatePath("/app");
  redirect("/app/booking?ok=" + encodeURIComponent(bookingCode));
}

// ===== Ajukan invoice (draft → pending_payment) =====
export async function ajukanInvoice(formData: FormData) {
  const user = await requireUser("booking");
  const bookingId = Number(formData.get("bookingId"));

  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: { pilgrims: true, departure: { include: { package: true } }, invoices: true },
  });
  if (!b || b.tenantId !== user.tenantId) redirect("/app/booking?err=tidak_ditemukan");
  if (!canTransition({ draft: ["pending_payment", "cancelled"], pending_payment: ["confirmed", "cancelled"], confirmed: ["completed", "cancelled"], cancelled: [], completed: [] }, b.status, "pending_payment"))
    redirect("/app/booking?err=transisi");
  if (b.invoices.some((i) => i.status !== "void")) redirect("/app/booking?err=invoice_ada");

  const number = await nextNumber(db, user.tenantId, "Invoice", "INV", 4);
  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + 30);

  await db.$transaction(async (tx) => {
    await tx.invoice.create({
      data: {
        tenantId: user.tenantId,
        bookingId: b.id,
        number,
        status: "issued",
        subtotalAmount: b.grossAmount,
        discountAmount: b.discountAmount,
        totalAmount: b.netAmount,
        issuedAt: new Date(),
        dueAt,
        lines: {
          create: [
            {
              lineNo: 1,
              description: `${b.departure.package.name} (${b.departure.code}) — ${b.pilgrims.length} jamaah`,
              quantity: b.pilgrims.length,
              unitPriceAmount: b.pilgrims.length > 0 ? Math.round(b.grossAmount / b.pilgrims.length) : 0,
              lineTotalAmount: b.grossAmount,
            },
          ],
        },
      },
    });
    await tx.booking.update({ where: { id: b.id }, data: { status: "pending_payment" } });

    // Posting jurnal double-entry (ADR-007): DR Piutang / CR Pendapatan
    await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Penerbitan invoice ${number} — ${b.code}`,
      source: "AUTO_INVOICE",
      refType: "Invoice",
      refId: number,
      entryDate: new Date(),
      lines: [
        { accountCode: "1-1300", debit: b.netAmount },
        { accountCode: "4-4100", credit: b.netAmount },
      ],
    });

    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "INVOICE_ISSUED",
      subjectType: "Invoice",
      subjectId: number,
      summary: `Invoice ${number} diterbitkan untuk ${b.code} — total Rp ${b.netAmount.toLocaleString("id-ID")}`,
      meta: { booking: b.code, total: b.netAmount, dueAt: dueAt.toISOString().slice(0, 10) },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Invoice",
      aggregateId: number,
      eventType: "InvoiceIssued",
      payload: { invoiceId: number, booking: b.code, total: b.netAmount },
    });
  });

  revalidatePath("/app/booking");
  revalidatePath("/app/keuangan");
}

// ===== Konfirmasi booking (harus lunas & terekonsiliasi) =====
export async function konfirmasiBooking(formData: FormData) {
  const user = await requireUser("booking");
  const bookingId = Number(formData.get("bookingId"));

  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: { invoices: { include: { receipts: true } } },
  });
  if (!b || b.tenantId !== user.tenantId) redirect("/app/booking?err=tidak_ditemukan");
  if (b.status !== "pending_payment") redirect("/app/booking?err=transisi");

  const lunas = b.invoices.filter((i) => i.status !== "void");
  const belumLunas = lunas.length === 0 || lunas.some((i) => i.status !== "paid");
  const adaBelumRekonsiliasi = lunas.some((i) => i.receipts.some((r) => r.verificationStatus !== "reconciled" && r.verificationStatus !== "reversed"));
  if (belumLunas) redirect("/app/booking?err=belum_lunas");
  if (adaBelumRekonsiliasi) redirect("/app/booking?err=belum_rekonsiliasi");

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: b.id }, data: { status: "confirmed", confirmedAt: new Date() } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "BOOKING_CONFIRMED",
      subjectType: "Booking",
      subjectId: b.code,
      summary: `Booking ${b.code} dikonfirmasi — pembayaran lunas & terekonsiliasi`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Booking",
      aggregateId: b.code,
      eventType: "BookingConfirmed",
      payload: { bookingId: b.code },
    });
  });

  revalidatePath("/app/booking");
  revalidatePath("/app");
}

// ===== Batalkan booking (lepas kursi; dilarang bila sudah ada pembayaran) =====
export async function batalkanBooking(formData: FormData) {
  const user = await requireUser("booking");
  const bookingId = Number(formData.get("bookingId"));
  const alasan = String(formData.get("alasan") ?? "").trim() || "(tanpa alasan tercatat)";

  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: { pilgrims: true, invoices: { include: { receipts: true } } },
  });
  if (!b || b.tenantId !== user.tenantId) redirect("/app/booking?err=tidak_ditemukan");
  if (!["draft", "pending_payment", "confirmed"].includes(b.status)) redirect("/app/booking?err=transisi");

  const adaPembayaran = b.invoices.some((i) => i.receipts.some((r) => r.verificationStatus !== "reversed"));
  if (adaPembayaran) {
    // Refund/reversal adalah workflow terpisah (Fase 2) — konsistensi dana wajib dijaga
    redirect("/app/booking?err=ada_pembayaran");
  }

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: b.id }, data: { status: "cancelled" } });
    // Lepas kursi secara konsisten
    const kursi = b.pilgrims.filter((bp) => bp.status === "ikut").length;
    if (kursi > 0) {
      await tx.departure.updateMany({
        where: { id: b.departureId, reserved: { gte: kursi } },
        data: { reserved: { decrement: kursi } },
      });
    }
    // Void invoice yang belum dibayar (+ pembalikan jurnal piutang)
    for (const inv of b.invoices) {
      if (["draft", "issued", "overdue"].includes(inv.status)) {
        await tx.invoice.update({ where: { id: inv.id }, data: { status: "void" } });
        // Pembalikan jurnal penerbitan (tanpa receipt aktif — dijaga guard di atas)
        await postJournal(tx, {
          tenantId: user.tenantId,
          memo: `Pembalikan jurnal — invoice ${inv.number} di-void (booking ${b.code} dibatalkan)`,
          source: "REVERSAL",
          refType: "Invoice",
          refId: inv.number,
          entryDate: new Date(),
          lines: [
            { accountCode: "4-4100", debit: inv.totalAmount },
            { accountCode: "1-1300", credit: inv.totalAmount },
          ],
        });
      }
    }
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "BOOKING_CANCELLED",
      subjectType: "Booking",
      subjectId: b.code,
      summary: `Booking ${b.code} dibatalkan — kursi dilepas, alasan: ${alasan}`,
      meta: { alasan, kursiDilepas: b.pilgrims.length },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Booking",
      aggregateId: b.code,
      eventType: "BookingCancelled",
      payload: { bookingId: b.code, alasan },
    });
  });

  revalidatePath("/app/booking");
  revalidatePath("/app/keuangan");
  revalidatePath("/app");
}

// ===== Selesaikan booking setelah kepulangan =====
export async function selesaikanBooking(formData: FormData) {
  const user = await requireUser("booking");
  const bookingId = Number(formData.get("bookingId"));
  const b = await db.booking.findUnique({ where: { id: bookingId }, include: { departure: true } });
  if (!b || b.tenantId !== user.tenantId) redirect("/app/booking?err=tidak_ditemukan");
  if (b.status !== "confirmed") redirect("/app/booking?err=transisi");
  if (b.departure.status !== "completed") redirect("/app/booking?err=keberangkatan");

  await db.$transaction(async (tx) => {
    await tx.booking.update({ where: { id: b.id }, data: { status: "completed" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "BOOKING_COMPLETED",
      subjectType: "Booking",
      subjectId: b.code,
      summary: `Booking ${b.code} selesai — bukti kepulangan keberangkatan ${b.departure.code} tercatat`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Booking",
      aggregateId: b.code,
      eventType: "BookingCompleted",
      payload: { bookingId: b.code },
    });
  });

  revalidatePath("/app/booking");
}

// Generator nomor dokumen: suffix maksimum + 1 (aman dari nomor non-kontinu), unique per tenant (constraint DB).
async function nextNumber(
  client: Prisma.TransactionClient | PrismaClient,
  tenantId: number,
  model: "Invoice" | "Receipt" | "Booking",
  prefix: string,
  pad: number
): Promise<string> {
  const tahun = new Date().getFullYear();
  const field = model === "Invoice" ? "number" : model === "Receipt" ? "number" : "code";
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
