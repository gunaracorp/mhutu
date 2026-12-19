"use server";

// Batch 9 (ADR-037) — Pembayaran utang pemasok + aktivitas penagihan AR.
// Jurnal: DR 2-2100 Utang Pemasok / CR 1-1000 Kas & Bank (berimbang, immutable).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";

async function nomorBerikut(tenantId: number, prefix: string): Promise<string> {
  const tahun = new Date().getFullYear();
  const rows = await db.supplierPayment.findMany({
    where: { tenantId, number: { startsWith: `${prefix}-${tahun}-` } },
    select: { number: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r.number).split("-").pop() ?? "0", 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${tahun}-${String(max + 1).padStart(4, "0")}`;
}

// Catat pembayaran ke pemasok untuk satu faktur utang (AR-037/AP close-loop).
export async function bayarPemasok(formData: FormData) {
  const user = await requireUser("ar-ap");
  const invoiceId = Number(formData.get("invoiceId"));
  const amount = Math.round(Number(formData.get("amount") ?? 0) || 0);
  const method = String(formData.get("method") ?? "transfer");
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!Number.isInteger(invoiceId) || amount <= 0) redirect("/app/ar-ap?err=isi");
  if (!["transfer", "tunai"].includes(method)) redirect("/app/ar-ap?err=isi");

  const nomor = await nomorBerikut(user.tenantId, "PAY-SUP");
  const hasil = await db.$transaction(async (tx) => {
    const inv = await tx.supplierInvoice.findFirst({
      where: { id: invoiceId, tenantId: user.tenantId },
    });
    if (!inv) return { ok: false as const, reason: "tidak_ditemukan" };
    if (["lunas", "dibatalkan"].includes(inv.status)) return { ok: false as const, reason: "status_final" };
    const outstanding = inv.amount - inv.paidAmount;
    if (amount > outstanding) return { ok: false as const, reason: "melebihi_outstanding" };

    const jurnal = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Pembayaran utang pemasok ${inv.number} — ${nomor}`,
      source: "SUPPLIER_PAYMENT",
      refType: "SupplierPayment",
      refId: nomor,
      lines: [
        { accountCode: "2-2100", debit: amount },
        { accountCode: "1-1000", credit: amount },
      ],
    });

    const paidAmount = inv.paidAmount + amount;
    const status = paidAmount >= inv.amount ? "lunas" : "sebagian";
    await tx.supplierPayment.create({
      data: {
        tenantId: user.tenantId, supplierInvoiceId: inv.id, number: nomor,
        amount, paidAt: new Date(), method, note, createdByName: user.name, journalNumber: jurnal,
      },
    });
    await tx.supplierInvoice.update({ where: { id: inv.id }, data: { paidAmount, status } });

    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "SUPPLIER_PAYMENT", subjectType: "SupplierInvoice", subjectId: inv.publicId,
      summary: `Pembayaran ${nomor} sebesar Rp ${amount.toLocaleString("id-ID")} untuk ${inv.number} (status → ${status})`,
      meta: { nomor, amount, status, jurnal },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "SupplierPayment", aggregateId: nomor,
      eventType: "SUPPLIER_PAYMENT_RECORDED", payload: { nomor, invoiceNumber: inv.number, amount, status },
    });
    return { ok: true as const, nomor };
  });

  if (!hasil.ok) redirect(`/app/ar-ap?err=${hasil.reason}`);
  revalidatePath("/app/ar-ap");
  redirect(`/app/ar-ap?ok=${encodeURIComponent(hasil.nomor)}`);
}

// Follow-up penagihan AR → CrmActivity (kind=penagihan, terhubung ke invoice).
export async function buatPenagihan(formData: FormData) {
  const user = await requireUser("ar-ap");
  const invoiceId = Number(formData.get("invoiceId"));
  const subject = String(formData.get("subject") ?? "").trim();
  const dueAt = String(formData.get("dueAt") ?? "").trim();
  if (!Number.isInteger(invoiceId) || !subject) redirect("/app/ar-ap?err=isi");

  const inv = await db.invoice.findFirst({ where: { id: invoiceId, tenantId: user.tenantId } });
  if (!inv) redirect("/app/ar-ap?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.crmActivity.create({
      data: {
        tenantId: user.tenantId,
        kind: "penagihan",
        subject,
        detail: `Follow-up pembayaran invoice ${inv.number}`,
        refType: "Invoice",
        refPublicId: inv.publicId,
        dueAt: dueAt ? new Date(dueAt) : null,
        ownerName: user.name,
        ownerRole: user.role,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "COLLECTION_ACTIVITY", subjectType: "Invoice", subjectId: inv.publicId,
      summary: `Aktivitas penagihan dibuat untuk ${inv.number}: ${subject}`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "CrmActivity", aggregateId: inv.publicId,
      eventType: "COLLECTION_ACTIVITY_CREATED", payload: { invoice: inv.number, subject, dueAt: dueAt || null },
    });
  });
  revalidatePath("/app/ar-ap");
  redirect("/app/ar-ap?ok=penagihan");
}
