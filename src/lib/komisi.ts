// MHUTU — Engine komisi agen (Batch 3, ADR-009)
// Akrual dibuat saat penerimaan terekonsiliasi (basis = alokasi aktif receipt),
// posting jurnal: DR Beban Komisi Agen (5-5200) / CR Utang Komisi Agen (2-2200).
// Payout: DR Utang Komisi Agen / CR Kas & Bank. Pembalikan selalu entry baru.
import { postJournal, type Db } from "./journal";
import { logAudit, emitOutbox } from "./audit";

// Mode komisi (selaras kolom Agent): rate_bps = persentase basis (bps), fixed = nominal tetap per jamaah "ikut",
// tiered = tingkatan bertingkat berdasar kumulatif penjualan terekonsiliasi tahun berjalan (Batch 4, ADR-012).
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
  return 0; // tiered dihitung lewat hitungKomisiTiered (butuh db)
}

export function deskripsiMode(agent: { commissionMode: string; commissionRateBps: number; commissionFixedAmount: number }): string {
  if (agent.commissionMode === "rate_bps") return `${(agent.commissionRateBps / 100).toLocaleString("id-ID")}% dari nilai terekonsiliasi`;
  if (agent.commissionMode === "fixed") return `Nominal tetap per jamaah`;
  if (agent.commissionMode === "tiered") return `Tingkatan bertingkat (kumulatif penjualan)`;
  return agent.commissionMode;
}

// PPh 23 atas komisi jasa — dipotong saat payout (bps; default 200 = 2%).
export function pajakKomisi(amount: number, taxBps: number): number {
  return Math.round(Math.round(amount * Math.max(taxBps, 0)) / 10_000);
}

export type HasilTier = { rateBps: number; tierName: string | null; kumulatif: number };

// Batch 4 (ADR-012): pilih tingkat TERTINGGI yang tercapai oleh kumulatif penjualan
// terekonsiliasi tahun berjalan (basis komisi aktif + basis berjalan).
export async function hitungKomisiTiered(
  db: Db,
  tenantId: number,
  agentId: number,
  basisBerjalan: number
): Promise<HasilTier> {
  const tahun = new Date().getFullYear();
  const sebelumnya = await db.commission.findMany({
    where: { tenantId, agentId, status: { in: ["accrued", "paid"] }, accrualAt: { gte: new Date(`${tahun}-01-01T00:00:00`) } },
    select: { basisAmount: true },
  });
  const kumulatif = sebelumnya.reduce((s, k) => s + k.basisAmount, 0) + basisBerjalan;
  const tiers = await db.commissionTier.findMany({
    where: { tenantId, active: true, OR: [{ agentId }, { agentId: null }] },
    orderBy: { minBasisAmount: "desc" },
  });
  const terpilih = tiers.find((t) => kumulatif >= t.minBasisAmount);
  if (!terpilih) return { rateBps: 0, tierName: null, kumulatif };
  return { rateBps: terpilih.rateBps, tierName: terpilih.name, kumulatif };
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

  // Batch 4: mode tiered memilih tingkat dari kumulatif penjualan terekonsiliasi tahun berjalan.
  let amount = 0;
  let rateBps = agent.commissionMode === "rate_bps" ? agent.commissionRateBps : 0;
  let tierName: string | null = null;
  if (agent.commissionMode === "tiered") {
    const hasil = await hitungKomisiTiered(db, ctx.tenantId, agent.id, ctx.alokasi);
    rateBps = hasil.rateBps;
    tierName = hasil.tierName;
    amount = Math.round(Math.round(ctx.alokasi * hasil.rateBps) / 10_000);
  } else {
    amount = hitungKomisi(agent, ctx.alokasi, pax);
  }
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
      rateBps: agent.commissionMode === "rate_bps" || agent.commissionMode === "tiered" ? rateBps : 0,
      tierName,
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

  // Batch 7 (ADR-032) — komisi strukturen berjenjang untuk upline (dalam transaksi yang sama).
  await akrualKomisiStruktur(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName,
    actorRole: ctx.actorRole,
    downlineAgentId: agent.id,
    downlineName: agent.displayName,
    basisAmount: ctx.alokasi,
    receipt: ctx.receipt,
    booking: ctx.booking,
  });

  return number;
}

// ===== Batch 7 (ADR-032) — Komisi strukturen multi-level =====
// Baris struktur: agentId (downline) → uplineAgentId pada level 1..3 dengan bps.
// Saat penjualan downline terekonsiliasi, setiap upline memperoleh komisi
// berjenjang dari BASIS yang sama (bukan dari nominal komisi downline).

const LEVEL_STRUKTUR_MAKS = 3;

type Actor2 = { actorName: string; actorRole: string };

export type StrukturError = { kode: string; pesan: string };
export class StrukturException extends Error {
  kode: string;
  constructor(kode: string, pesan: string) {
    super(pesan);
    this.kode = kode;
  }
}

// Validasi rantai: level 1..3, bukan diri sendiri, upline aktif satu tenant,
// TIDAK ADA siklus (upline tidak boleh kembali mencapai downline), dan
// total kedalaman rantai maksimum 3 level.
export async function validasiStruktur(
  db: Db,
  tenantId: number,
  agentId: number,
  uplineAgentId: number,
  level: number
): Promise<void> {
  if (!Number.isInteger(level) || level < 1 || level > LEVEL_STRUKTUR_MAKS) {
    throw new StrukturException("level", `Level harus 1..${LEVEL_STRUKTUR_MAKS}.`);
  }
  if (agentId === uplineAgentId) {
    throw new StrukturException("diri_sendiri", "Agen tidak dapat menjadi upline dirinya sendiri.");
  }
  const [downline, upline] = await Promise.all([
    db.agent.findFirst({ where: { id: agentId, tenantId } }),
    db.agent.findFirst({ where: { id: uplineAgentId, tenantId } }),
  ]);
  if (!downline || !upline) {
    throw new StrukturException("tidak_ditemukan", "Agen downline/upline tidak ditemukan pada tenant ini.");
  }
  if (upline.status !== "aktif") {
    throw new StrukturException("upline_nonaktif", `Upline ${upline.displayName} berstatus nonaktif.`);
  }
  // Anti-siklus: ikuti semua rantai aktif dari upline ke atas; jika mencapai downline → siklus.
  // Kedalaman rantai di atas upline juga dibatasi (3 - level) agar total ≤ 3 level.
  const bolehNaik = LEVEL_STRUKTUR_MAKS - level;
  const antre: { id: number; depth: number }[] = [{ id: uplineAgentId, depth: 0 }];
  const kunjungan = new Set<number>([agentId]);
  while (antre.length) {
    const now = antre.shift()!;
    if (now.depth >= bolehNaik) continue;
    if (now.id === agentId) {
      throw new StrukturException("siklus", "Struktur membentuk siklus — upline mencapai downline kembali.");
    }
    const naik = await db.commissionStructure.findMany({
      where: { tenantId, agentId: now.id, active: true },
      select: { uplineAgentId: true },
    });
    for (const n of naik) {
      if (n.uplineAgentId === agentId) {
        throw new StrukturException("siklus", "Struktur membentuk siklus — upline mencapai downline kembali.");
      }
      if (!kunjungan.has(n.uplineAgentId)) {
        kunjungan.add(n.uplineAgentId);
        antre.push({ id: n.uplineAgentId, depth: now.depth + 1 });
      }
    }
  }
}

// Upsert baris struktur (unik per tenant+downline+level). Validasi rantai wajib lolos.
export async function aturStruktur(
  db: Db,
  ctx: Actor2 & { tenantId: number; agentId: number; uplineAgentId: number; level: number; bps: number; note?: string | null }
): Promise<{ created: boolean }> {
  if (!Number.isInteger(ctx.bps) || ctx.bps < 0 || ctx.bps > 10_000) {
    throw new StrukturException("bps", "bps harus 0..10000 (10000 bps = 100%).");
  }
  await validasiStruktur(db, ctx.tenantId, ctx.agentId, ctx.uplineAgentId, ctx.level);
  const lama = await db.commissionStructure.findUnique({
    where: { tenantId_agentId_level: { tenantId: ctx.tenantId, agentId: ctx.agentId, level: ctx.level } },
  });
  await db.commissionStructure.upsert({
    where: { tenantId_agentId_level: { tenantId: ctx.tenantId, agentId: ctx.agentId, level: ctx.level } },
    create: {
      tenantId: ctx.tenantId, agentId: ctx.agentId, uplineAgentId: ctx.uplineAgentId,
      level: ctx.level, bps: ctx.bps, active: true, note: ctx.note?.trim() || null,
    },
    update: { uplineAgentId: ctx.uplineAgentId, bps: ctx.bps, active: true, note: ctx.note?.trim() || null },
  });
  const downline = await db.agent.findUnique({ where: { id: ctx.agentId } });
  const upline = await db.agent.findUnique({ where: { id: ctx.uplineAgentId } });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: lama ? "STRUCTURE_UPDATED" : "STRUCTURE_CREATED",
    subjectType: "CommissionStructure", subjectId: `${downline?.code ?? ctx.agentId}→L${ctx.level}`,
    summary: `Struktur ${downline?.displayName ?? ctx.agentId} level ${ctx.level} → ${upline?.displayName ?? ctx.uplineAgentId} (${(ctx.bps / 100).toLocaleString("id-ID")}% dari basis)`,
    meta: { agentId: ctx.agentId, uplineAgentId: ctx.uplineAgentId, level: ctx.level, bps: ctx.bps },
  });
  return { created: !lama };
}

export async function nonaktifkanStruktur(
  db: Db,
  ctx: Actor2 & { tenantId: number; structureId: number }
): Promise<void> {
  const baris = await db.commissionStructure.findFirst({ where: { id: ctx.structureId, tenantId: ctx.tenantId } });
  if (!baris) throw new StrukturException("tidak_ditemukan", "Baris struktur tidak ditemukan.");
  await db.commissionStructure.update({ where: { id: baris.id }, data: { active: false } });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: "STRUCTURE_DEACTIVATED",
    subjectType: "CommissionStructure", subjectId: String(baris.id),
    summary: `Struktur level ${baris.level} (downline ${baris.agentId}) dinonaktifkan — akrual baru berhenti`,
    meta: { structureId: baris.id },
  });
}

type AkrualStrukturCtx = Actor2 & {
  tenantId: number;
  downlineAgentId: number;
  downlineName: string;
  basisAmount: number;
  receipt: { id: number; number: string; receivedAt: Date };
  booking: { id: number; code: string };
};

// Akrual berjenjang: ikuti rantai aktif level 1→3 dari downline; setiap upline
// mendapat komisi = round(basis × bps / 10000). Idempoten per receipt+upline:
// komisi Struktur yang sudah ada (bukan cancelled) dilewati. Dipanggil DALAM
// transaksi rekonsiliasi yang sama — pembatalan receipt otomatis ikut membatalkan
// komisi struktur karena semua memakai receiptId yang sama.
export async function akrualKomisiStruktur(db: Db, ctx: AkrualStrukturCtx): Promise<string[]> {
  const dibuat: string[] = [];
  let current = ctx.downlineAgentId;
  for (let level = 1; level <= LEVEL_STRUKTUR_MAKS; level++) {
    const baris = await db.commissionStructure.findUnique({
      where: { tenantId_agentId_level: { tenantId: ctx.tenantId, agentId: current, level } },
    });
    if (!baris || !baris.active) break; // rantai putus → berhenti deterministik
    const upline = await db.agent.findUnique({ where: { id: baris.uplineAgentId } });
    if (!upline || upline.status !== "aktif") break;

    const sudah = await db.commission.findFirst({
      where: {
        tenantId: ctx.tenantId, receiptId: ctx.receipt.id, agentId: upline.id,
        tierName: `Struktur L${level}`, status: { in: ["accrued", "paid"] },
      },
    });
    if (sudah) { current = upline.id; continue; }

    const amount = Math.round(Math.round(ctx.basisAmount * baris.bps) / 10_000);
    if (amount <= 0) { current = upline.id; continue; }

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
        tenantId: ctx.tenantId, agentId: upline.id, bookingId: ctx.booking.id, receiptId: ctx.receipt.id,
        number, basisAmount: ctx.basisAmount, rateBps: baris.bps, tierName: `Struktur L${level}`,
        amount, status: "accrued", accrualAt: new Date(),
      },
    });
    const jrn = await postJournal(db, {
      tenantId: ctx.tenantId,
      memo: `Akrual komisi struktur L${level} ${number} — ${upline.displayName} (dari penjualan ${ctx.downlineName}, ${ctx.booking.code})`,
      source: "AUTO_COMMISSION_STRUCTURE",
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
      actorName: ctx.actorName, actorRole: ctx.actorRole,
      actionCode: "COMMISSION_STRUCTURE_ACCRUED",
      subjectType: "Commission", subjectId: number,
      summary: `Komisi struktur L${level} ${number} untuk ${upline.displayName} — basis Rp ${ctx.basisAmount.toLocaleString("id-ID")} × ${(baris.bps / 100).toLocaleString("id-ID")}% = Rp ${amount.toLocaleString("id-ID")}`,
      meta: { level, bps: baris.bps, amount, downline: ctx.downlineAgentId, receipt: ctx.receipt.number },
    });
    await emitOutbox(db, {
      tenantId: ctx.tenantId,
      aggregateType: "Commission",
      aggregateId: number,
      eventType: "CommissionStructureAccrued",
      payload: { commission: number, upline: upline.code, level, amount },
    });
    dibuat.push(number);
    current = upline.id;
  }
  return dibuat;
}

// ===== Batch 7 — Rekap SPT Masa PPh 23 (format umum, ADR-032) =====
// Rekap bulanan (masa pajak) atas komisi yang SUDAH DIBAYAR (payout) pada tahun
// berjalan: bruto = jumlah komisi dibayar, PPh 23 = pajakKomisi(amount, taxBps)
// per baris saat payout. FORMAT UMUM MHUTU — bukan format resmi DJP; header
// disclaimer ikut dalam ekspor CSV. RBAC pajak (FINANCE/DIREKTUR) di route.
export type RekapSptRow = {
  masa: string; // YYYY-MM
  agentCode: string;
  agentName: string;
  npwp: string | null;
  buktiCount: number;
  bruto: number;
  pph: number;
};

export async function rekapSpt23(db: Db, tenantId: number, tahun: number): Promise<RekapSptRow[]> {
  const awal = new Date(`${tahun}-01-01T00:00:00`);
  const akhir = new Date(`${tahun + 1}-01-01T00:00:00`);
  const list = await db.commission.findMany({
    where: { tenantId, status: "paid", paidAt: { gte: awal, lt: akhir } },
    include: { agent: { select: { code: true, displayName: true, npwp: true, taxBps: true } } },
    orderBy: [{ paidAt: "asc" }, { id: "asc" }],
  });
  const map = new Map<string, RekapSptRow>();
  for (const k of list) {
    const masa = k.paidAt!.toISOString().slice(0, 7);
    const kunci = `${masa}|${k.agent.code}`;
    const e = map.get(kunci) ?? {
      masa, agentCode: k.agent.code, agentName: k.agent.displayName, npwp: k.agent.npwp ?? null,
      buktiCount: 0, bruto: 0, pph: 0,
    };
    e.buktiCount += 1;
    e.bruto += k.amount;
    e.pph += pajakKomisi(k.amount, k.agent.taxBps);
    map.set(kunci, e);
  }
  return [...map.values()].sort((a, b) => (a.masa < b.masa ? -1 : a.masa > b.masa ? 1 : a.agentCode.localeCompare(b.agentCode)));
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
