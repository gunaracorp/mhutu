// Verifikasi Batch 4 — cek efek refund parsial, komisi tiered, dan neraca saldo
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

async function main() {
  const r4 = await db.receipt.findFirst({ where: { number: "RCP-2026-0004" }, include: { allocations: true } });
  console.log("RCP-2026-0004 status:", r4.verificationStatus, "| alokasi aktif:", r4.allocations.reduce((s, a) => s + a.amount, 0));

  const i4 = await db.invoice.findFirst({ where: { number: "INV-2026-0004" }, include: { receipts: { include: { allocations: true } } } });
  const terbayar = i4.receipts.filter((r) => r.verificationStatus !== "reversed").reduce((s, r) => s + r.allocations.reduce((s2, a) => s2 + a.amount, 0), 0);
  console.log("INV-2026-0004 status:", i4.status, "| total:", i4.totalAmount, "| terbayar:", terbayar);

  const kms1 = await db.commission.findFirst({ where: { number: "KMS-2026-0001" } });
  console.log("KMS-2026-0001 (komisi dari receipt refund parsial):", kms1.status, kms1.amount);

  const rfds = await db.refund.findMany({ orderBy: { id: "asc" }, select: { number: true, kind: true, amount: true, status: true, journalRef: true, approvedBy1: true, approvedBy2: true } });
  console.log("Refunds:", JSON.stringify(rfds));

  // Neraca saldo
  const lines = await db.journalLine.findMany();
  const map = new Map();
  for (const l of lines) {
    const cur = map.get(l.accountCode) ?? { d: 0, k: 0 };
    cur.d += l.debit; cur.k += l.credit;
    map.set(l.accountCode, cur);
  }
  let td = 0, tk = 0;
  for (const [kode, v] of [...map.entries()].sort()) {
    td += v.d; tk += v.k;
    console.log(`  ${kode}: D=${v.d} K=${v.k} saldo=${v.d - v.k}`);
  }
  console.log("NERACA TOTAL: D =", td, "| K =", tk, "| SEIMBANG:", td === tk);

  const pajak = await db.journalLine.findMany({ where: { accountCode: "2-2300" } });
  console.log("2-2300 Utang PPh 23:", pajak.reduce((s, l) => s + l.credit - l.debit, 0));

  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
