// MHUTU — Jurnal double-entry (Batch 2 / M3 + Batch 3)
// Aturan posting (ADR-007, ADR-009, ADR-010):
//  - Penerbitan invoice      -> DR Piutang Jamaah  / CR Pendapatan Paket
//  - Rekonsiliasi penerimaan -> DR Kas & Bank      / CR Piutang Jamaah (atau Pendapatan bila tanpa invoice)
//  - Akrual komisi agen      -> DR Beban Komisi    / CR Utang Komisi Agen
//  - Payout komisi agen      -> DR Utang Komisi Agen / CR Kas & Bank
//  - Refund dana penuh       -> DR Piutang/Pendapatan / CR Kas (pembalik jurnal kas)
//  - Reversal/void           -> entry pembalik (baris di-swap), jurnal asli tidak pernah diubah
//  - Jurnal manual           -> wajib berimbang (total debit == total kredit)
import type { PrismaClient, Prisma } from "@prisma/client";

export type Db = PrismaClient | Prisma.TransactionClient;

export const AKUN: { kode: string; nama: string }[] = [
  { kode: "1-1000", nama: "Kas & Bank" },
  { kode: "1-1300", nama: "Piutang Jamaah" },
  { kode: "1-1400", nama: "Akumulasi Penyusutan" }, // Batch 9 (ADR-038) — kontra-aset
  { kode: "1-1500", nama: "Persediaan" },           // Batch 9 (ADR-039) — perlengkapan dari pemasok
  { kode: "1-4500", nama: "Aset Revaluasi Kurs" },
  { kode: "2-2100", nama: "Utang Pemasok" },
  { kode: "2-2200", nama: "Utang Komisi Agen" },
  { kode: "2-2300", nama: "Utang Pajak PPh 23" },
  { kode: "2-2400", nama: "Cadangan Revaluasi Kurs" },
  { kode: "2-2500", nama: "Utang PPh 21" },          // Batch 9 (ADR-041)
  { kode: "2-2600", nama: "Utang Potongan Gaji" },   // Batch 9 (ADR-041) — kasbon/cicilan dipotong dari payroll
  { kode: "3-3100", nama: "Ekuitas Pemilik" },
  { kode: "4-4100", nama: "Pendapatan Paket" },
  { kode: "4-4200", nama: "Pendapatan Selisih Kurs" },
  { kode: "5-5100", nama: "Beban Operasional" },
  { kode: "5-5200", nama: "Beban Komisi Agen" },
  { kode: "5-5300", nama: "Beban Selisih Kurs" },
  { kode: "5-5400", nama: "Beban Penyusutan" },      // Batch 9 (ADR-038)
  { kode: "5-5500", nama: "Beban Gaji & Tunjangan" }, // Batch 9 (ADR-041)
];

export const AKUN_MAP = Object.fromEntries(AKUN.map((a) => [a.kode, a.nama])) as Record<string, string>;

export type JournalLineInput = { accountCode: string; debit?: number; credit?: number };

// Nomor jurnal: suffix maksimum + 1 per tahun (selaras ADR-005).
export async function nextJournalNumber(db: Db, tenantId: number, tahun: number): Promise<string> {
  const rows = await db.journalEntry.findMany({
    where: { tenantId, number: { startsWith: `JRN-${tahun}-` } },
    select: { number: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r.number).split("-").pop() ?? "0", 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `JRN-${tahun}-${String(max + 1).padStart(4, "0")}`;
}

// Posting satu entry berimbang. Melempar error bila tidak berimbang — di dalam
// $transaction error otomatis menggagalkan mutasi domain yang bersamaannya.
export async function postJournal(
  db: Db,
  data: {
    tenantId: number;
    memo: string;
    source: "OPENING" | "AUTO_INVOICE" | "AUTO_RECEIPT" | "AUTO_COMMISSION" | "AUTO_COMMISSION_STRUCTURE" | "COMMISSION_PAYOUT" | "REFUND" | "REVERSAL" | "AUTO_SUPPLIER_INVOICE" | "SUPPLIER_PAYMENT" | "DEPRECIATION" | "PAYROLL" | "MANUAL";
    entryDate?: Date;
    refType?: string;
    refId?: string;
    lines: JournalLineInput[];
  }
): Promise<string> {
  const lines = data.lines
    .map((l) => ({
      accountCode: l.accountCode,
      accountName: AKUN_MAP[l.accountCode] ?? l.accountCode,
      debit: Math.round(l.debit ?? 0),
      credit: Math.round(l.credit ?? 0),
    }))
    .filter((l) => l.debit > 0 || l.credit > 0);

  const totalDebit = lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = lines.reduce((s, l) => s + l.credit, 0);
  if (lines.length < 2) throw new Error("Jurnal minimal dua baris");
  if (totalDebit <= 0) throw new Error("Nilai jurnal harus di atas nol");
  if (totalDebit !== totalCredit) {
    throw new Error(`Jurnal tidak berimbang: debit ${totalDebit} != kredit ${totalCredit}`);
  }

  const tahun = (data.entryDate ?? new Date()).getFullYear();
  const number = await nextJournalNumber(db, data.tenantId, tahun);
  const entry = await db.journalEntry.create({
    data: {
      tenantId: data.tenantId,
      number,
      entryDate: data.entryDate ?? new Date(),
      memo: data.memo,
      source: data.source,
      refType: data.refType ?? null,
      refId: data.refId ?? null,
      status: "posted",
      lines: { create: lines },
    },
  });
  return entry.number;
}

// Entry pembalik: ambil jurnal asli lalu tukar debit/kredit tanpa menyentuh baris lama.
export async function reverseJournal(
  db: Db,
  data: {
    tenantId: number;
    originalRefType: string;
    originalRefId: string;
    memo: string;
    entryDate?: Date;
  }
): Promise<string | null> {
  const asli = await db.journalEntry.findFirst({
    where: { tenantId: data.tenantId, refType: data.originalRefType, refId: data.originalRefId, source: { in: ["AUTO_INVOICE", "AUTO_RECEIPT", "MANUAL"] } },
    include: { lines: true },
  });
  // Catatan: entry AUTO_COMMISSION / COMMISSION_PAYOUT / REFUND dibalik lewat helper
  // spesifik di lib/komisi.ts & actions (bukan lewat fungsi ini) agar memo tetap spesifik.
  if (!asli) return null;
  return postJournal(db, {
    tenantId: data.tenantId,
    memo: data.memo,
    source: "REVERSAL",
    refType: data.originalRefType,
    refId: data.originalRefId,
    entryDate: data.entryDate,
    lines: asli.lines.map((l) => ({ accountCode: l.accountCode, debit: l.credit, credit: l.debit })),
  });
}
