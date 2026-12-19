// MHUTU — Approval workflow perubahan struktur komisi + laporan kepatuhan MLM
// (Batch 8, ADR-034). Pelengkap komisi strukturen ADR-032.
//
// Aturan (semua divalidasi server, bukan hanya UI):
//   1. PEMISAHAN TUGAS — FINANCE/DIREKTUR mengusulkan; hanya DIREKTUR yang
//      menyetujui/menolak; penyetujui ≠ pengusul (dijaga di level user id).
//   2. TITIK OTORITATIF TUNGGAL — anti-siklus & validasi rantai dijalankan ULANG
//      saat approval (aturStruktur), karena struktur lain dapat berubah antara
//      usulan dan approval. Baris struktur hanya lahir dari request disetujui,
//      dalam transaksi yang sama.
//   3. JEJAK PENUH — setiap langkah ter-audit (STRUKTUR_REQUEST_CREATED /
//      _APPROVED / _REJECTED). Request tidak pernah dihapus.
//   4. LAPORAN KEPATUHAN MLM — deterministik & explainable: setiap temuan
//      menyertakan angka sumbernya. Bukan penilaian hukum — alat bantu
//      pengawasan internal (disclaimer tampil di UI & ekspor).
import type { Db } from "./journal";
import { logAudit } from "./audit";
import { aturStruktur, validasiStruktur, StrukturException } from "./komisi";

type Actor3 = {
  tenantId: number;
  requestedByUserId?: number;
  requestedByName?: string;
  requestedByRole?: string;
  decidedByUserId?: number;
  decidedByName?: string;
  decidedByRole?: string;
  actorName: string;
  actorRole: string;
};

export class UsulanException extends Error {
  kode: string;
  constructor(kode: string, pesan: string) {
    super(pesan);
    this.kode = kode;
  }
}

// Usulkan perubahan/tambahan baris struktur. Validasi cepat di sini (UX),
// validasi OTORITATIF tetap dijalankan ulang saat approval.
export async function usulkanPerubahanStruktur(
  db: Db,
  ctx: Actor3 & { agentId: number; uplineAgentId: number; level: number; bps: number; note?: string | null }
): Promise<{ id: number; publicId: string }> {
  if (!Number.isInteger(ctx.agentId) || !Number.isInteger(ctx.uplineAgentId) || !Number.isInteger(ctx.level) || !Number.isInteger(ctx.bps)) {
    throw new UsulanException("isi", "Formulir usulan belum lengkap.");
  }
  if (ctx.requestedByUserId == null || !ctx.requestedByName || !ctx.requestedByRole) {
    throw new UsulanException("isi", "Identitas pengusul wajib.");
  }
  if (ctx.agentId === ctx.uplineAgentId) {
    throw new UsulanException("diri_sendiri", "Agen tidak dapat menjadi upline dirinya sendiri.");
  }
  // Satu usulan terbuka per (tenant, downline, level) — cegah antrean ganda.
  const terbuka = await db.commissionChangeRequest.findFirst({
    where: { tenantId: ctx.tenantId, agentId: ctx.agentId, level: ctx.level, status: "menunggu" },
  });
  if (terbuka) {
    throw new UsulanException("sudah_ada", `Sudah ada usulan menunggu untuk downline #${ctx.agentId} level ${ctx.level}.`);
  }
  // Fail-fast utk UX: rantai/siklus divalidasi SEKARANG (pesan langsung) — dan
  // tetap divalidasi ULANG saat approval (satu-satunya titik otoritatif).
  await validasiStruktur(db, ctx.tenantId, ctx.agentId, ctx.uplineAgentId, ctx.level);
  const req = await db.commissionChangeRequest.create({
    data: {
      tenantId: ctx.tenantId,
      agentId: ctx.agentId, uplineAgentId: ctx.uplineAgentId,
      level: ctx.level, bps: ctx.bps, note: ctx.note?.trim() || null,
      status: "menunggu",
      requestedByUserId: ctx.requestedByUserId, requestedByName: ctx.requestedByName, requestedByRole: ctx.requestedByRole,
    },
  });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.requestedByName, actorRole: ctx.requestedByRole,
    actionCode: "STRUKTUR_REQUEST_CREATED",
    subjectType: "CommissionChangeRequest", subjectId: req.publicId,
    summary: `Usulan struktur: downline #${ctx.agentId} L${ctx.level} → upline #${ctx.uplineAgentId} (${(ctx.bps / 100).toLocaleString("id-ID")}% dari basis) — menunggu DIREKTUR`,
    meta: { requestId: req.id, agentId: ctx.agentId, uplineAgentId: ctx.uplineAgentId, level: ctx.level, bps: ctx.bps },
  });
  return { id: req.id, publicId: req.publicId };
}

async function muatRequest(db: Db, tenantId: number, requestId: number) {
  const req = await db.commissionChangeRequest.findFirst({ where: { id: requestId, tenantId } });
  if (!req) throw new UsulanException("tidak_ditemukan", "Usulan tidak ditemukan pada tenant ini.");
  return req;
}

function jagaPersetujuan(
  req: { status: string; requestedByUserId: number },
  ctx: Actor3
) {
  if (ctx.decidedByRole !== "DIREKTUR") {
    throw new UsulanException("peran", "Hanya DIREKTUR yang dapat menyetujui/menolak usulan struktur.");
  }
  if (ctx.decidedByUserId === req.requestedByUserId) {
    throw new UsulanException("sendiri", "Pengusul tidak dapat menyetujui/menolak usulannya sendiri (pemisahan tugas).");
  }
  if (req.status !== "menunggu") {
    throw new UsulanException("status", `Usulan sudah diputuskan (status: ${req.status}).`);
  }
}

// Setujui → aturStruktur dijalankan pada transaksi yang sama (validasi rantai
// + anti-siklus OTORITATIF di sini). Bila validasi gagal, exception naik dan
// request TETAP menunggu — keputusan tidak pernah menghasilkan struktur rusak.
export async function setujuiPerubahanStruktur(
  db: Db,
  ctx: Actor3 & { requestId: number; decideNote?: string | null }
): Promise<{ structureCreated: boolean }> {
  const req = await muatRequest(db, ctx.tenantId, ctx.requestId);
  jagaPersetujuan(req, ctx);
  if (!ctx.decidedByUserId || !ctx.decidedByName || !ctx.decidedByRole) {
    throw new UsulanException("isi", "Identitas penyetuju wajib.");
  }
  const hasil = await aturStruktur(db, {
    tenantId: ctx.tenantId,
    agentId: req.agentId, uplineAgentId: req.uplineAgentId,
    level: req.level, bps: req.bps,
    note: req.note ? `${req.note} (via usulan #${req.id})` : `via usulan #${req.id}`,
    actorName: ctx.decidedByName, actorRole: ctx.decidedByRole,
  });
  await db.commissionChangeRequest.update({
    where: { id: req.id },
    data: {
      status: "disetujui",
      decidedByUserId: ctx.decidedByUserId, decidedByName: ctx.decidedByName, decidedByRole: ctx.decidedByRole,
      decideNote: ctx.decideNote?.trim() || null, decidedAt: new Date(),
    },
  });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.decidedByName, actorRole: ctx.decidedByRole,
    actionCode: "STRUKTUR_REQUEST_APPROVED",
    subjectType: "CommissionChangeRequest", subjectId: req.publicId,
    summary: `Usulan #${req.id} DISETUJUI — struktur downline #${req.agentId} L${req.level} → upline #${req.uplineAgentId} aktif`,
    meta: { requestId: req.id, structureCreated: hasil.created },
  });
  return { structureCreated: hasil.created };
}

export async function tolakPerubahanStruktur(
  db: Db,
  ctx: Actor3 & { requestId: number; decideNote?: string | null }
): Promise<void> {
  const req = await muatRequest(db, ctx.tenantId, ctx.requestId);
  jagaPersetujuan(req, ctx);
  if (!ctx.decidedByUserId || !ctx.decidedByName || !ctx.decidedByRole) {
    throw new UsulanException("isi", "Identitas pengambil keputusan wajib.");
  }
  await db.commissionChangeRequest.update({
    where: { id: req.id },
    data: {
      status: "ditolak",
      decidedByUserId: ctx.decidedByUserId, decidedByName: ctx.decidedByName, decidedByRole: ctx.decidedByRole,
      decideNote: ctx.decideNote?.trim() || null, decidedAt: new Date(),
    },
  });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.decidedByName, actorRole: ctx.decidedByRole,
    actionCode: "STRUKTUR_REQUEST_REJECTED",
    subjectType: "CommissionChangeRequest", subjectId: req.publicId,
    summary: `Usulan #${req.id} DITOLAK — downline #${req.agentId} L${req.level} tidak diubah`,
    meta: { requestId: req.id },
  });
}

// ===== Laporan kepatuhan MLM (ADR-034) =====
// Deterministik: setiap temuan membawa angka sumbernya (evidence-first).
// Bukan penilaian hukum — alat bantu pengawasan internal tenant.
export type TemuanKepatuhan = {
  kode: string;
  severity: "info" | "peringatan";
  judul: string;
  detail: string;
};

export type LaporanKepatuhanStruktur = {
  ringkas: {
    barisAktif: number;
    usulanMenunggu: number;
    downlineTerikat: number;
    bpsKumulatifMaks: number;
  };
  temuan: TemuanKepatuhan[];
};

export async function laporanKepatuhanStruktur(db: Db, tenantId: number): Promise<LaporanKepatuhanStruktur> {
  const struktur = await db.commissionStructure.findMany({
    where: { tenantId, active: true },
    include: {
      agent: { select: { id: true, code: true, displayName: true } },
      upline: { select: { id: true, code: true, displayName: true } },
    },
    orderBy: [{ agentId: "asc" }, { level: "asc" }],
  });
  const menunggu = await db.commissionChangeRequest.count({ where: { tenantId, status: "menunggu" } });

  const temuan: TemuanKepatuhan[] = [];

  // 1. bps kumulatif per downline — total upline take dari BASIS tidak boleh > 100%.
  const perDownline = new Map<number, { total: number; nama: string; baris: number }>();
  for (const s of struktur) {
    const e = perDownline.get(s.agentId) ?? { total: 0, nama: s.agent.displayName, baris: 0 };
    e.total += s.bps;
    e.baris += 1;
    perDownline.set(s.agentId, e);
  }
  let bpsMaks = 0;
  for (const [agentId, e] of perDownline) {
    bpsMaks = Math.max(bpsMaks, e.total);
    if (e.total > 10_000) {
      temuan.push({
        kode: "bps_kumulatif_lebih_100",
        severity: "peringatan",
        judul: `bps kumulatif ${e.nama} melebihi 100%`,
        detail: `Total ${(e.total / 100).toLocaleString("id-ID")}% dari basis (${e.baris} baris aktif, agen #${agentId}). Upline secara gabungan mengambil lebih dari seluruh basis komisi downline — tinjau rate.`,
      });
    }
  }

  // 2. Konsentrasi upline — satu upline memegang ≥5 downline langsung aktif (level 1).
  const perUpline = new Map<number, { jumlah: number; nama: string }>();
  for (const s of struktur) {
    if (s.level !== 1) continue;
    const e = perUpline.get(s.uplineAgentId) ?? { jumlah: 0, nama: s.upline.displayName };
    e.jumlah += 1;
    perUpline.set(s.uplineAgentId, e);
  }
  for (const [uplineId, e] of perUpline) {
    if (e.jumlah >= 5) {
      temuan.push({
        kode: "konsentrasi_upline",
        severity: "info",
        judul: `Konsentrasi pada ${e.nama}`,
        detail: `${e.jumlah} downline langsung aktif (level 1) memakai upline yang sama (agen #${uplineId}). Konsentrasi tinggi perlu dipantau — kegagalan satu upline memengaruhi banyak downline.`,
      });
    }
  }

  // 3. Komisi strukturen tanpa penjualan langsung — upline aktif mengambil komisi
  //    struktur tetapi tidak punya satu pun komisi penjualan sendiri (bukan Struktur)
  //    yang terekonsiliasi. Karakteristik yang wajib terlihat, bukan otomatis salah.
  for (const [uplineId, e] of perUpline) {
    const komisiLangsung = await db.commission.count({
      where: { tenantId, agentId: uplineId, status: { in: ["accrued", "paid"] }, tierName: { not: { startsWith: "Struktur" } } },
    });
    if (komisiLangsung === 0) {
      temuan.push({
        kode: "komisi_tanpa_penjualan",
        severity: "peringatan",
        judul: `${e.nama} memperoleh komisi struktur tanpa penjualan langsung`,
        detail: `Agen #${uplineId} aktif sebagai upline ${e.jumlah} downline tetapi tidak memiliki komisi penjualan sendiri yang terekonsiliasi. Pastikan aktivitas upline nyata (membina/mendampingi), bukan sekadar pungutan keanggotaan.`,
      });
    }
  }

  // 4. Kedalaman rantai maksimum terpakai (level 3) — informasi kedalaman hampir batas.
  const l3 = struktur.filter((s) => s.level === 3);
  if (l3.length > 0) {
    temuan.push({
      kode: "level_maks_terpakai",
      severity: "info",
      judul: `Rantai level 3 terpakai (${l3.length} baris)`,
      detail: `Batas maksimum kedalaman ADR-032 adalah 3 level. Baris level 3 aktif: ${l3.map((s) => `${s.agent.displayName}→${s.upline.displayName}`).join(", ")}. Sistem menolak kedalaman di atas itu.`,
    });
  }

  // 5. Usulan menunggu — antrean keputusan DIREKTUR.
  if (menunggu > 0) {
    temuan.push({
      kode: "usulan_menunggu",
      severity: "info",
      judul: `${menunggu} usulan struktur menunggu keputusan`,
      detail: "Pemisahan tugas ADR-034: usulan hanya aktif setelah DIREKTUR (≠ pengusul) menyetujui.",
    });
  }

  const urutan = { peringatan: 0, info: 1 } as const;
  temuan.sort((a, b) => urutan[a.severity] - urutan[b.severity] || a.kode.localeCompare(b.kode));

  return {
    ringkas: {
      barisAktif: struktur.length,
      usulanMenunggu: menunggu,
      downlineTerikat: perDownline.size,
      bpsKumulatifMaks: bpsMaks,
    },
    temuan,
  };
}

// CSV laporan kepatuhan (BOM + ";" — selaras ekspor lain). Disclaimer eksplisit:
// bukan putusan hukum, alat bantu pengawasan internal.
export function csvKepatuhanStruktur(l: LaporanKepatuhanStruktur): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [
    `# MHUTU laporan kepatuhan struktur komisi — diekspor ${new Date().toISOString()}`,
    "# DISCLAIMER: alat bantu pengawasan internal — BUKAN penilaian/putusan hukum.",
    ["Severity", "Kode", "Judul", "Detail"].join(";"),
  ];
  for (const t of l.temuan) {
    lines.push([t.severity, t.kode, t.judul, t.detail].map(esc).join(";"));
  }
  lines.push(["TOTAL", String(l.temuan.length), `peringatan=${l.temuan.filter((t) => t.severity === "peringatan").length}`, `info=${l.temuan.filter((t) => t.severity === "info").length}`].map(esc).join(";"));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

// Ekspor StrukturException agar actions bisa membedakan tanpa import ganda.
export { StrukturException };
