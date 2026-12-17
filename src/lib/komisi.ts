// MHUTU — Engine komisi agen (Batch 3, ADR-009)
// Akrual dibuat saat penerimaan terekonsiliasi (basis = alokasi aktif receipt),
// posting jurnal: DR Beban Komisi Agen (5-5200) / CR Utang Komisi Agen (2-2200).
// Payout: DR Utang Komisi Agen / CR Kas & Bank. Pembalikan selalu entry baru.
import type { Prisma } from "@prisma/client";
import { postJournal, type Db } from "./journal";
import { logAudit, emitOutbox } from "./audit";

// Mode komisi (selaras kolom Agent): rate_bps = persentase basis (bps), fixed = nominal tetap per jamaah "ikut".
export function hitungKomisi(
  agent: { commissionMode: string; commissionRateBps: number; commissionFixedAmount: number },
  basisAmount: number,
  jumlahPax: number
): number {
  if (agent.commissionMode === "rate_bps") {
    return Math.round(Math.round(basisAmount * agent.commissionRateBps) / 10_000);
  }
  if (agent.commissionMode === "fixed") {
    return agent.commissionFixedAmount * Math.max(jumlahPax, 0);
  }
  return 0;
}

export function deskripsiMode(agent: { commissionMode: string; commissionRateBps: number; commissionFixedAmount: number }): string {
  if (agent.commissionMode === "rate_bps") return `${(agent.commissionRateBps / 100).toLocaleString("id-ID")}% dari nilai terekonsiliasi`;
  if (agent.commissionMode === "fixed") return `Nominal tetap per jamaah`;
  return agent.commissionMode;
}

type AkrualCtx = {
  db: Db;
  tenantId: number;
  actorName: string;
  actorRole: string;
  receipt: { id: number; number: string; receivedAt: Date };
  booking: { id: number; code: string };
  alokasi: number;
};

// Buat akrual komisi untuk 1 receipt terekonsiliasi (dipanggil dalam $transaction yang sama).
// Idempoten per receipt: tidak membuat duplikat bila sudah ada komisi aktif (bukan cancelled).
export async function akrualKomisiReceipt(ctx: AkrualCtx): Promise<string | null> {
  const { db } = ctx;
  const booking = await db.booking.findUnique({
    where: { id: ctx.booking.id },
    include: { agent: true, pilgrims: true },
  });
  if (!booking?.agentId || !booking.agent) return null;
  const agent = booking.agent;
  if (agent.status !== "aktif") return null;

  const sudah = await db.commission.findFirst({
    where: { tenantId: ctx.tenantId, receiptId: ctx.receipt.id, status: { in: ["accrued", "paid"] } },
  });
  if (sudah) return null;

  const pax = booking.pilgrims.filter((p) => p.status === "ikut").length;
  const amount = hitungKomisi(agent, ctx.alokasi, pax);
  if (amount <= 0) return null;

  const tahun = new Date().getFullYear();
  const rows = await db.commission.findMany({
    where: { tenantId: ctx.tenantId, number: { startsWith: `KMS-${tahun}-` } },
    select: { number: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r.number).split("-").pop() ?? "0", 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  const number = `KMS-${tahun}-${String(max + 1).padStart(4, "0")}`;

  const komisi = await db.commission.create({
    data: {
      tenantId: ctx.tenantId,
      agentId: agent.id,
      bookingId: booking.id,
      receiptId: ctx.receipt.id,
      number,
      basisAmount: ctx.alokasi,
      rateBps: agent.commissionMode === "rate_bps" ? agent.commissionRateBps : 0,
      amount,
      status: "accrued",
      accrualAt: new Date(),
    },
  });

  // Akrual (ADR-009): DR Beban Komisi / CR Utang Komisi Agen
  const jrn = await postJournal(db, {
    tenantId: ctx.tenantId,
    memo: `Akrual komisi agen ${number} — ${agent.displayName} (${booking.code}, receipt ${ctx.receipt.number})`,
    source: "AUTO_COMMISSION",
    refType: "Commission",
    refId: number,
    entryDate: ctx.receipt.receivedAt,
    lines: [
      { accountCode: "5-5200", debit: amount },
      { accountCode: "2-2200", credit: amount },
    ],
  });
  await db.commission.update({ where: { id: komisi.id }, data: { journalRef: jrn } });

  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName,
    actorRole: ctx.actorRole,
    actionCode: "COMMISSION_ACCRUED",
    subjectType: "Commission",
    subjectId: number,
    summary: `Akrual komisi ${number} untuk ${agent.displayName} — basis Rp ${ctx.alokasi.toLocaleString("id-ID")}, komisi Rp ${amount.toLocaleString("id-ID")}`,
    meta: { receipt: ctx.receipt.number, booking: booking.code, agent: agent.code, amount },
  });
  await emitOutbox(db, {
    tenantId: ctx.tenantId,
    aggregateType: "Commission",
    aggregateId: number,
    eventType: "CommissionAccrued",
    payload: { commission: number, agent: agent.code, amount },
  });

  return number;
}

type CancelCtx = {
  db: Db;
  tenantId: number;
  actorName: string;
  actorRole: string;
  memoPrefix: string;
};

// Batalkan semua komisi aktif milik sebuah receipt + posting entry pembalik bila perlu.
// Dipanggil saat receipt di-reversal atau refund diproses (jurnal asli tidak pernah diubah).
export async function batalkanKomisiUntukReceipt(ctx: CancelCtx, receiptId: number): Promise<number> {
  const list = await ctx.db.commission.findMany({
    where: { tenantId: ctx.tenantId, receiptId, status: { in: ["accrued", "paid"] } },
    include: { agent: true },
  });
  let n = 0;
  for (const k of list) {
    if (k.status === "paid") {
      // Payout sudah keluar kas — balik: DR Kas / CR Utang Komisi
      await postJournal(ctx.db, {
        tenantId: ctx.tenantId,
        memo: `${ctx.memoPrefix} — pembalikan payout komisi ${k.number}`,
        source: "REVERSAL",
        refType: "Commission",
        refId: k.number,
        entryDate: new Date(),
        lines: [
          { accountCode: "1-1000", debit: k.amount },
          { accountCode: "2-2200", credit: k.amount },
        ],
      });
    } else {
      // Akrual belum dibayar — balik: DR Utang Komisi / CR Beban Komisi
      await postJournal(ctx.db, {
        tenantId: ctx.tenantId,
        memo: `${ctx.memoPrefix} — pembalikan akrual komisi ${k.number}`,
        source: "REVERSAL",
        refType: "Commission",
        refId: k.number,
        entryDate: new Date(),
        lines: [
          { accountCode: "2-2200", debit: k.amount },
          { accountCode: "5-5200", credit: k.amount },
        ],
      });
    }
    await ctx.db.commission.update({
      where: { id: k.id },
      data: { status: "cancelled" },
    });
    await logAudit(ctx.db, {
      tenantId: ctx.tenantId,
      actorName: ctx.actorName,
      actorRole: ctx.actorRole,
      actionCode: "COMMISSION_CANCELLED",
      subjectType: "Commission",
      subjectId: k.number,
      summary: `${ctx.memoPrefix} — komisi ${k.number} (${k.agent.displayName}) dibatalkan beserta jurnalnya`,
      meta: { commission: k.number, amount: k.amount, statusLama: k.status },
    });
    await emitOutbox(ctx.db, {
      tenantId: ctx.tenantId,
      aggregateType: "Commission",
      aggregateId: k.number,
      eventType: "CommissionCancelled",
      payload: { commission: k.number, amount: k.amount },
    });
    n++;
  }
  return n;
}
