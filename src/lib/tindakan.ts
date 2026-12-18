// F048 — Mesin usulan tindakan (rule engine deterministik, TANPA LLM).
// Aturan dijalankan pada data tenant; hasil = ActionDraft berstatus diusulkan.
// Eksekusi HANYA setelah disetujui manusia (DIREKTUR) — human-in-the-loop.
import type { PrismaClient } from "@prisma/client";

export type RuleHasil = {
  ruleCode: string;
  title: string;
  rationale: string;
  payload: Record<string, unknown>;
};

// R1 — invoice issued melewati dueAt (belum void/paid) → usul pengingat tegas.
// R2 — kebijakan melewati nextReviewAt (status aktif) → usul jadwalkan review.
// R3 — item inventaris di bawah reorderPoint → usul pesanan pembelian.
export async function jalankanAturan(db: PrismaClient, tenantId: number): Promise<RuleHasil[]> {
  const hasil: RuleHasil[] = [];
  const now = new Date();

  const overdue = await db.invoice.findMany({
    where: { tenantId, status: { in: ["issued", "overdue"] }, dueAt: { lt: now } },
    select: { id: true, number: true, totalAmount: true, dueAt: true },
    take: 5,
    orderBy: { dueAt: "asc" },
  });
  for (const inv of overdue) {
    const hari = Math.floor((now.getTime() - inv.dueAt!.getTime()) / 86400000);
    hasil.push({
      ruleCode: "R-OVERDUE-INV",
      title: `Kirim pengingat tegas untuk ${inv.number}`,
      rationale: `Invoice ${inv.number} (Rp ${inv.totalAmount.toLocaleString("id-ID")}) melewati jatuh tempo ${hari} hari pada ${inv.dueAt!.toISOString().slice(0, 10)} — aturan R1 (formula v1, ADR-022).`,
      payload: { jenis: "pengingat_invoice", invoiceId: inv.id, invoiceNumber: inv.number, hariTerlambat: hari },
    });
  }

  const policies = await db.policyItem.findMany({
    where: { tenantId, status: "aktif", nextReviewAt: { lt: now } },
    select: { id: true, code: true, title: true, nextReviewAt: true },
    take: 5,
    orderBy: { nextReviewAt: "asc" },
  });
  for (const p of policies) {
    const hari = Math.floor((now.getTime() - p.nextReviewAt!.getTime()) / 86400000);
    hasil.push({
      ruleCode: "R-POLICY-REVIEW",
      title: `Jadwalkan review kebijakan ${p.code}`,
      rationale: `Kebijakan ${p.code} — ${p.title} melewati tanggal review ${p.nextReviewAt!.toISOString().slice(0, 10)} (${hari} hari) — aturan R2.`,
      payload: { jenis: "tugas_kepatuhan", policyId: p.id, policyCode: p.code, hariTerlambat: hari },
    });
  }

  const lowStock = await db.inventoryItem.findMany({
    where: { tenantId, status: "aktif" },
    select: { id: true, sku: true, name: true, qtyOnHand: true, reorderPoint: true, unit: true, unitCostAmount: true },
    take: 5,
  });
  for (const it of lowStock) {
    if (it.qtyOnHand > it.reorderPoint) continue;
    hasil.push({
      ruleCode: "R-STOCK-LOW",
      title: `Pesankan stok ${it.name} (${it.sku})`,
      rationale: `Stok ${it.qtyOnHand} ${it.unit} di bawah titik pesan ulang ${it.reorderPoint} ${it.unit} — aturan R3.`,
      payload: { jenis: "tugas_pembelian", itemId: it.id, sku: it.sku, qtyOnHand: it.qtyOnHand, reorderPoint: it.reorderPoint },
    });
  }

  return hasil;
}
