"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { TRANSISI_SUPPLIER_ORDER } from "@/lib/pemasok";

function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}

// Tambah pemasok — role OPERASIONAL/DIREKTUR (RBAC di level halaman)
export async function tambahPemasok(fd: FormData) {
  const user = await requireUser("pemasok");
  const displayName = str(fd, "displayName");
  const category = str(fd, "category") || "hotel";
  if (!displayName) redirect("/app/pemasok?err=nama");

  const count = await db.supplier.count({ where: { tenantId: user.tenantId } });
  await db.supplier.create({
    data: {
      tenantId: user.tenantId,
      code: `SUP-${String(count + 1).padStart(3, "0")}`,
      displayName,
      category,
      contactName: str(fd, "contactName") || null,
      phone: str(fd, "phone") || null,
      country: str(fd, "country") || "SA",
      contractNote: str(fd, "contractNote") || null,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "SUPPLIER_CREATED",
    subjectType: "Supplier",
    summary: `Pemasok baru terdaftar: ${displayName} (${category})`,
  });
  revalidatePath("/app/pemasok");
}

// Buat pesanan layanan (PO) — kurs lock dicatat saat pesanan dibuat (ADR-014)
export async function buatPesanan(fd: FormData) {
  const user = await requireUser("pemasok");
  const supplierId = Number(fd.get("supplierId"));
  const serviceDesc = str(fd, "serviceDesc");
  const amount = Math.round(Number(fd.get("amount") ?? 0));
  const currency = str(fd, "currency") || "SAR";
  const rateToIdr = Math.round(Number(fd.get("rateToIdr") ?? 4200));
  const promisedAt = str(fd, "promisedAt");
  const departureId = Number(fd.get("departureId")) || null;
  if (!supplierId || !serviceDesc || !amount || amount <= 0) redirect("/app/pemasok?err=form");

  const supplier = await db.supplier.findFirst({ where: { id: supplierId, tenantId: user.tenantId } });
  if (!supplier) redirect("/app/pemasok?err=form");

  const count = await db.supplierOrder.count({ where: { tenantId: user.tenantId } });
  const number = `PO-2026-${String(count + 1).padStart(4, "0")}`;
  await db.supplierOrder.create({
    data: {
      tenantId: user.tenantId,
      supplierId,
      departureId,
      number,
      serviceDesc,
      currency,
      amount,
      rateToIdr,
      promisedAt: promisedAt ? new Date(promisedAt) : null,
      status: "dipesan",
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "SUPPLIER_ORDER_CREATED",
    subjectType: "SupplierOrder",
    subjectId: number,
    summary: `Pesanan layanan dibuat untuk ${supplier.displayName} — kurs lock ${rateToIdr} IDR/${currency}`,
    meta: { amount, currency, rateToIdr },
  });
  await emitOutbox(db, {
    tenantId: user.tenantId,
    aggregateType: "SupplierOrder",
    aggregateId: number,
    eventType: "supplier.order.created",
    payload: { supplierId, amount, currency, rateToIdr },
  });
  revalidatePath("/app/pemasok");
}

// Transisi status pesanan — hanya lewat state machine (ADR-01); pemenuhan wajib bukti
export async function ubahStatusPesanan(fd: FormData) {
  const user = await requireUser("pemasok");
  const orderId = Number(fd.get("orderId"));
  const next = str(fd, "next");
  const evidence = str(fd, "evidenceNote");

  const order = await db.supplierOrder.findFirst({
    where: { id: orderId, tenantId: user.tenantId },
    include: { supplier: true },
  });
  if (!order) redirect("/app/pemasok?err=form");
  if (!(TRANSISI_SUPPLIER_ORDER[order.status] ?? []).includes(next)) redirect("/app/pemasok?err=transisi");
  if (next === "terpenuhi" && !evidence) redirect("/app/pemasok?err=bukti");

  await db.supplierOrder.update({
    where: { id: order.id },
    data: {
      status: next,
      fulfilledAt: next === "terpenuhi" ? new Date() : order.fulfilledAt,
      evidenceNote: evidence || order.evidenceNote,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "SUPPLIER_ORDER_STATUS",
    subjectType: "SupplierOrder",
    subjectId: order.number,
    summary: `Pesanan ${order.number} (${order.supplier.displayName}): ${order.status} → ${next}${evidence ? ` · bukti: ${evidence}` : ""}`,
    meta: { from: order.status, to: next },
  });
  revalidatePath("/app/pemasok");
}

// Simulasi keterlambatan pemasok — read-only (tidak mengubah data), hasil via query params (blueprint §5.2)
export async function jalankanSimulasi(fd: FormData) {
  await requireUser("pemasok");
  const supplierId = Number(fd.get("supplierId"));
  const delay = Math.max(1, Math.min(30, Number(fd.get("delayHari") ?? 2)));
  redirect(`/app/pemasok?sim=${supplierId}&hari=${delay}`);
}
