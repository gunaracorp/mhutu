// F018/F034/F035 — Skor EXPLAINABLE: setiap faktor terlihat dan berformula versi.
// MHUTU menampilkan bobot — berbeda dengan skor industri yang bobotnya tertutup.
// Formula tersimpan di docs/DECISION_LOG.md ADR-022 (v1: skor-lead, varian-penjualan,
// skor-kesehatan komposit 5 komponen).

// ===== F018 — Skor lead (0..100), semua faktor terekspos =====
export type LeadFaktor = { nama: string; poin: number; detail: string };

export function skorLead(lead: {
  source: string;
  status: string;
  phone: string | null;
  email: string | null;
  nextFollowUpAt: Date | null;
  createdAt: Date;
  bookings: { id: number }[];
}, now: Date): { skor: number; faktor: LeadFaktor[] } {
  const faktor: LeadFaktor[] = [];

  // F1 sumber (maks 30)
  const bobotSumber: Record<string, number> = {
    Referral: 30, Pameran: 25, WhatsApp: 20, Instagram: 15, Google: 12, "Walk-in": 18,
  };
  const poinSumber = bobotSumber[lead.source] ?? 10;
  faktor.push({ nama: "Sumber masuk", poin: poinSumber, detail: `${lead.source} (bobot tabel ADR-022)` });

  // F2 kelengkapan kontak (maks 20)
  const poinKontak = (lead.phone ? 12 : 0) + (lead.email ? 8 : 0);
  faktor.push({ nama: "Kelengkapan kontak", poin: poinKontak, detail: `${lead.phone ? "telepon ada (12)" : "telepon kosong (0)"} + ${lead.email ? "email ada (8)" : "email kosong (0)"}` });

  // F3 keterikatan pipeline (maks 25)
  const bobotStatus: Record<string, number> = { baru: 5, dihubungi: 10, kualifikasi: 18, konversi: 25, hilang: 0 };
  faktor.push({ nama: "Tahap pipeline", poin: bobotStatus[lead.status] ?? 5, detail: `status ${lead.status}` });

  // F4 kedisiplinan follow-up (maks 15) — jadwal berikutnya terpasang & tidak terlewat
  if (lead.nextFollowUpAt) {
    const lewat = lead.nextFollowUpAt.getTime() < now.getTime();
    faktor.push({ nama: "Follow-up terjadwal", poin: lewat ? 6 : 15, detail: lewat ? "jadwal terlewat (6)" : "jadwal aktif (15)" });
  } else {
    faktor.push({ nama: "Follow-up terjadwal", poin: 0, detail: "belum ada jadwal" });
  }

  // F5 sinyal transaksi (maks 10) — booking terhubung
  faktor.push({ nama: "Booking terhubung", poin: lead.bookings.length > 0 ? 10 : 0, detail: `${lead.bookings.length} booking` });

  const skor = Math.min(100, faktor.reduce((s, f) => s + f.poin, 0));
  return { skor, faktor };
}

export function kelasSkor(skor: number): { kelas: string; tone: string } {
  if (skor >= 75) return { kelas: "panas", tone: "bg-rose-100 text-rose-800 ring-rose-200" };
  if (skor >= 50) return { kelas: "hangat", tone: "bg-amber-100 text-amber-800 ring-amber-200" };
  if (skor >= 25) return { kelas: "sedang", tone: "bg-sky-100 text-sky-800 ring-sky-200" };
  return { kelas: "dingin", tone: "bg-slate-100 text-slate-700 ring-slate-200" };
}

// ===== F034 — Dekomposisi varians penjualan (volume × harga) =====
// ΔRevenue = ΔVolume × Harga0 + Volume1 × ΔHarga  (identitas eksak, TANPA sisa interaksi)
export function dekomposisiVarians(
  base: { volume: number; hargaRata: number },
  actual: { volume: number; hargaRata: number }
): { deltaVolume: number; deltaHarga: number; deltaTotal: number; efekVolume: number; efekHarga: number } {
  const deltaVolume = actual.volume - base.volume;
  const deltaHarga = actual.hargaRata - base.hargaRata;
  const efekVolume = deltaVolume * base.hargaRata;
  const efekHarga = actual.volume * deltaHarga;
  return {
    deltaVolume, deltaHarga,
    deltaTotal: actual.volume * actual.hargaRata - base.volume * base.hargaRata,
    efekVolume, efekHarga,
  };
}

// ===== F035 — Skor kesehatan eksekutif (0..100), komposit 5 komponen explainable =====
// Bobot: keuangan 30, operasional 25, kepatuhan 20, pemasok 15, pertumbuhan 10.
export const BOBOT_KESEHATAN = {
  keuangan: 30, operasional: 25, kepatuhan: 20, pemasok: 15, pertumbuhan: 10,
};

export function skorKesehatan(komponen: {
  ledgerSeimbang: boolean;
  rasioKasTerekonsiliasi: number; // 0..1
  keberangkatanTerblokirHard: number; // jumlah gate blocked
  totalKeberangkatanAktif: number;
  kepatuhanTerlambat: number;
  pemasokSlaPct: number | null; // 0..100, null = sampel belum cukup
  pertumbuhanPct: number; // -100..100
}): { total: number; rinci: { nama: string; skor: number; bobot: number; catatan: string }[] } {
  const rinci: { nama: string; skor: number; bobot: number; catatan: string }[] = [];

  // Keuangan (30): ledger 15 + rasio kas terekonsiliasi ×15
  const sKeu = (komponen.ledgerSeimbang ? 15 : 0) + Math.round(Math.min(1, Math.max(0, komponen.rasioKasTerekonsiliasi)) * 15);
  rinci.push({ nama: "Keuangan", skor: sKeu, bobot: BOBOT_KESEHATAN.keuangan, catatan: `ledger ${komponen.ledgerSeimbang ? "seimbang (+15)" : "TIDAK SEIMBANG (+0)"}, kas terekonsiliasi ${(komponen.rasioKasTerekonsiliasi * 100).toFixed(0)}%` });

  // Operasional (25): 25 − 12 per hard-gate blocked (min 0)
  const sOps = Math.max(0, 25 - komponen.keberangkatanTerblokirHard * 12);
  rinci.push({ nama: "Operasional", skor: sOps, bobot: BOBOT_KESEHATAN.operasional, catatan: `${komponen.keberangkatanTerblokirHard}/${komponen.totalKeberangkatanAktif} keberangkatan gate blocked (−12 each)` });

  // Kepatuhan (20): 20 − 5 per izin/tugas terlambat (min 0)
  const sKep = Math.max(0, 20 - komponen.kepatuhanTerlambat * 5);
  rinci.push({ nama: "Kepatuhan", skor: sKep, bobot: BOBOT_KESEHATAN.kepatuhan, catatan: `${komponen.kepatuhanTerlambat} item melewati jatuh tempo (−5 each)` });

  // Pemasok (15): SLA% × 15; null => 8 (belum cukup sampel — netral, bukan opini)
  const sSup = komponen.pemasokSlaPct == null ? 8 : Math.round((komponen.pemasokSlaPct / 100) * 15);
  rinci.push({ nama: "Pemasok", skor: sSup, bobot: BOBOT_KESEHATAN.pemasok, catatan: komponen.pemasokSlaPct == null ? "sampel SLA belum cukup (netral 8)" : `SLA terdokumentasi ${komponen.pemasokSlaPct}%` });

  // Pertumbuhan (10): 5 + 5 × clamp(pertumbuhan%/20, -1..1)
  const g = Math.max(-1, Math.min(1, komponen.pertumbuhanPct / 20));
  rinci.push({ nama: "Pertumbuhan", skor: Math.round(5 + 5 * g), bobot: BOBOT_KESEHATAN.pertumbuhan, catatan: `pertumbuhan penjualan ${komponen.pertumbuhanPct}% (normalisasi ±20%)` });

  const total = rinci.reduce((s, r) => s + r.skor, 0);
  return { total, rinci };
}
