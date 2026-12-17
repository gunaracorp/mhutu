"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";
import { canTransition, COMMISSION_TRANSITIONS } from "@/lib/state";
import { pajakKomisi } from "@/lib/komisi";

// ===== Bayar (payout) komisi agen — ADR-009 + Batch 4 (potong PPh 23) =====
// Jurnal: DR Utang Komisi Agen (2-2200, bruto) / CR Kas & Bank (1-1000, netto)
//         / CR Utang Pajak PPh 23 (2-2300, potongan pajak).
// Hanya komisi berstatus accrued yang dapat dibayar.
export async function bayarKomisi(formData: FormData) {
  const user = await requireUser("komisi");
  const commissionId = Number(formData.get("commissionId"));
  const payoutRef = String(formData.get("payoutRef") ?? "").trim() || null;

  const k = await db.commission.findUnique({ where: { id: commissionId }, include: { agent: true, booking: true } });
  if (!k || k.tenantId !== user.tenantId) redirect("/app/komisi?err=tidak_ditemukan");
  if (!canTransition(COMMISSION_TRANSITIONS, k.status, "paid")) redirect("/app/komisi?err=transisi");

  const pajak = pajakKomisi(k.amount, k.agent.taxBps);
  const netto = k.amount - pajak;

  await db.$transaction(async (tx) => {
    const jrn = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Payout komisi ${k.number} — ${k.agent.displayName} (${k.booking.code})${pajak > 0 ? ` — PPh 23 potongan ${pajak.toLocaleString("id-ID")}` : ""}`,
      source: "COMMISSION_PAYOUT",
      refType: "Commission",
      refId: k.number,
      entryDate: new Date(),
      lines: pajak > 0
        ? [
            { accountCode: "2-2200", debit: k.amount },
            { accountCode: "1-1000", credit: netto },
            { accountCode: "2-2300", credit: pajak },
          ]
        : [
            { accountCode: "2-2200", debit: k.amount },
            { accountCode: "1-1000", credit: k.amount },
          ],
    });
    await tx.commission.update({
      where: { id: k.id },
      data: { status: "paid", paidAt: new Date(), payoutRef, journalRef: jrn },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "COMMISSION_PAID",
      subjectType: "Commission",
      subjectId: k.number,
      summary: `Payout komisi ${k.number} ke ${k.agent.displayName} — bruto Rp ${k.amount.toLocaleString("id-ID")}, PPh 23 Rp ${pajak.toLocaleString("id-ID")}, netto Rp ${netto.toLocaleString("id-ID")}, jurnal ${jrn}`,
      meta: { agent: k.agent.code, bruto: k.amount, pajak, netto, payoutRef, journal: jrn },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Commission",
      aggregateId: k.number,
      eventType: "CommissionPaid",
      payload: { commission: k.number, agent: k.agent.code, bruto: k.amount, pajak, netto, journal: jrn },
    });
  });

  revalidatePath("/app/komisi");
  revalidatePath("/app/keuangan");
  revalidatePath("/app/pajak");
  revalidatePath("/app");
}

// ===== Batalkan komisi akrual manual (koreksi administratif, tetap tinggalkan jejak jurnal) =====
export async function batalkanKomisi(formData: FormData) {
  const user = await requireUser("komisi");
  const commissionId = Number(formData.get("commissionId"));
  const alasan = String(formData.get("alasan") ?? "").trim() || "(tanpa alasan)";

  const k = await db.commission.findUnique({ where: { id: commissionId }, include: { agent: true } });
  if (!k || k.tenantId !== user.tenantId) redirect("/app/komisi?err=tidak_ditemukan");
  if (!canTransition(COMMISSION_TRANSITIONS, k.status, "cancelled")) redirect("/app/komisi?err=transisi");

  await db.$transaction(async (tx) => {
    // Pembalikan akrual: DR Utang Komisi / CR Beban Komisi
    await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Pembalikan akrual komisi ${k.number} — dibatalkan manual (${alasan})`,
      source: "REVERSAL",
      refType: "Commission",
      refId: k.number,
      entryDate: new Date(),
      lines: [
        { accountCode: "2-2200", debit: k.amount },
        { accountCode: "5-5200", credit: k.amount },
      ],
    });
    await tx.commission.update({ where: { id: k.id }, data: { status: "cancelled" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "COMMISSION_CANCELLED",
      subjectType: "Commission",
      subjectId: k.number,
      summary: `Komisi ${k.number} (${k.agent.displayName}) dibatalkan manual — alasan: ${alasan}`,
      meta: { amount: k.amount, alasan },
    });
  });

  revalidatePath("/app/komisi");
}
