// ===== Batch 9 — CRM/ERP FULL POWER (ADR-037..043) =====
// Semua fungsi di sini MURNI & DETERMINISTIK (tanpa I/O) sehingga halaman, export CSV,
// dan script verifikasi memakai logika yang PERSIS sama (pola yang sama dengan lib lain).
// Tidak ada dependensi hosting/infrastruktur — semuanya berjalan di runtime Next.js biasa.

// ---------------------------------------------------------------------------
// ADR-037 — AR/AP & AGING (umur piutang/utang)
// ---------------------------------------------------------------------------
export const BUCKET_LABEL = {
  belum_jatuh_tempo: "Belum jatuh tempo",
  d1_30: "1–30 hari",
  d31_60: "31–60 hari",
  d61_90: "61–90 hari",
  d90_lebih: "> 90 hari",
} as const;

export type BucketKey = keyof typeof BUCKET_LABEL;
export const BUCKET_KEYS: BucketKey[] = ["belum_jatuh_tempo", "d1_30", "d31_60", "d61_90", "d90_lebih"];

// Batas hari jatuh tempo → bucket. Deterministik: hari dibulatkan ke bawah.
export function bucketAging(tanggalJatuhTempo: Date, hariIni: Date): BucketKey {
  const ms = hariIni.getTime() - tanggalJatuhTempo.getTime();
  const hari = Math.floor(ms / 86_400_000);
  if (hari <= 0) return "belum_jatuh_tempo";
  if (hari <= 30) return "d1_30";
  if (hari <= 60) return "d31_60";
  if (hari <= 90) return "d61_90";
  return "d90_lebih";
}

export type AgingRow = {
  key: string; // referensi dokumen (publicId / number)
  nama: string; // pihak (jamaah/pemasok)
  jatuhTempo: Date | null;
  outstanding: number;
  bucket: BucketKey;
};

export function ringkasAging(rows: AgingRow[]): { bucket: BucketKey; total: number; jumlah: number }[] {
  return BUCKET_KEYS.map((b) => ({
    bucket: b,
    total: rows.filter((r) => r.bucket === b).reduce((s, r) => s + r.outstanding, 0),
    jumlah: rows.filter((r) => r.bucket === b).length,
  }));
}

// ---------------------------------------------------------------------------
// ADR-038 — ASET TETAP & PENYUSUTAN GARIS LURUS
// ---------------------------------------------------------------------------
// monthlyAmount = round((cost − salvage) / life) — disimpan saat registrasi agar
// deterministik dan tampil identik di UI/CSV/verifikasi.
export function penyusutanBulanan(costAmount: number, salvageAmount: number, usefulLifeMonths: number): number {
  if (costAmount <= 0) throw new Error("Perolehan harus > 0");
  if (salvageAmount < 0 || salvageAmount >= costAmount) throw new Error("Nilai sisa wajib 0 ≤ sisa < perolehan");
  if (usefulLifeMonths < 1) throw new Error("Masa guna minimal 1 bulan");
  return Math.round((costAmount - salvageAmount) / usefulLifeMonths);
}

// Aset ikut run periode bila: aktif & tanggal perolehan ≤ akhir periode.
// (Penyusutan berhenti saat aset dihapuskan — tidak diprorata mundur.)
export function asetIkutRun(aset: { acquiredAt: Date; status: string }, period: string): boolean {
  if (aset.status !== "aktif") return false;
  const [y, m] = period.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) throw new Error("Format periode wajib YYYY-MM");
  const akhirPeriode = new Date(Date.UTC(y, m, 0, 23, 59, 59)); // hari terakhir bulan
  return aset.acquiredAt <= akhirPeriode;
}

// ---------------------------------------------------------------------------
// ADR-039 — THREE-WAY MATCH (PO × GR × Faktur pemasok)
// ---------------------------------------------------------------------------
export type MatchInputLine = {
  orderLineId: number;
  qtyOrdered: number;
  unitPriceOrdered: number;
  qtyReceived: number; // Σ GR posted utk baris PO tsb
  qtyInvoiced: number;
  unitPriceInvoiced: number;
};

export type MatchResult = {
  status: "match" | "partial" | "mismatch";
  detail: string[]; // penjelasan per baris — explainable, bukan black box
};

// Aturan (toleransi harga 0 — deterministik):
//  - mismatch bila harga faktur ≠ harga PO ATAU qty faktur > qty terima (faktur mendahului bukti)
//  - partial  bila GR belum menutup seluruh qty PO (masih sah — faktur terbuka menunggu sisa)
//  - match    bila harga sama, qty faktur ≤ qty terima, dan seluruh PO sudah terima
export function threeWayMatch(lines: MatchInputLine[]): MatchResult {
  const detail: string[] = [];
  let mismatch = false;
  let partial = false;
  for (const l of lines) {
    const hargaSama = l.unitPriceInvoiced === l.unitPriceOrdered;
    const fakturMelebihiTerima = l.qtyInvoiced > l.qtyReceived;
    if (!hargaSama) {
      mismatch = true;
      detail.push(`Baris #${l.orderLineId}: harga faktur ${l.unitPriceInvoiced} ≠ harga PO ${l.unitPriceOrdered} → MISMATCH`);
    }
    if (fakturMelebihiTerima) {
      mismatch = true;
      detail.push(`Baris #${l.orderLineId}: faktur ${l.qtyInvoiced} > diterima ${l.qtyReceived} → faktur mendahului bukti terima → MISMATCH`);
    }
    if (grMunggulPo(l)) {
      mismatch = true;
      detail.push(`Baris #${l.orderLineId}: diterima ${l.qtyReceived} > dipesan ${l.qtyOrdered} → GR melebihi PO → MISMATCH`);
    }
    if (hargaSama && !fakturMelebihiTerima && !grMunggulPo(l) && l.qtyReceived < l.qtyOrdered) {
      partial = true;
      detail.push(`Baris #${l.orderLineId}: GR ${l.qtyReceived}/${l.qtyOrdered} (parsial) → PARTIAL`);
    }
  }
  if (mismatch) return { status: "mismatch", detail };
  if (partial) return { status: "partial", detail };
  detail.push("Seluruh baris: harga faktur = PO, qty faktur ≤ qty terima, GR menutup PO → MATCH");
  return { status: "match", detail };
}

function grMunggulPo(l: MatchInputLine): boolean {
  return l.qtyReceived > l.qtyOrdered;
}

// ---------------------------------------------------------------------------
// ADR-041 — HRIS: payroll TER, hari cuti, screening kandidat FAIRNESS-GUARD
// ---------------------------------------------------------------------------
// PPh 21 bulanan = round(gaji pokok × TER bps / 10_000). Tarif TER (Tarif Efektif
// Rata-rata) diisi PER KARYAWAN dari tabel resmi yang berlaku oleh pengguna —
// sistem TIDAK PERNAH menebak tarif (disclaimer tampil di UI & CSV).
export function pph21Ter(baseAmount: number, terBps: number): number {
  if (baseAmount < 0) throw new Error("Gaji pokok tidak boleh negatif");
  if (terBps < 0 || terBps > 10_000) throw new Error("TER bps di luar rentang 0..10000");
  return Math.round((baseAmount * terBps) / 10_000);
}

export function hitungPayrollItem(input: {
  baseAmount: number;
  allowanceAmount: number;
  deductionAmount: number;
  terBps: number;
}): { baseAmount: number; allowanceAmount: number; deductionAmount: number; pph21Amount: number; netAmount: number } {
  const pph21Amount = pph21Ter(input.baseAmount, input.terBps);
  const netAmount = input.baseAmount + input.allowanceAmount - input.deductionAmount - pph21Amount;
  if (netAmount < 0) throw new Error("Neto negatif — potongan melebihi bruto");
  return {
    baseAmount: input.baseAmount,
    allowanceAmount: input.allowanceAmount,
    deductionAmount: input.deductionAmount,
    pph21Amount,
    netAmount,
  };
}

// Hari cuti inklusif (server-authoritative — klien tidak dipecaya).
export function hariCutiInklusif(startDate: Date, endDate: Date): number {
  const ms = endDate.getTime() - startDate.getTime();
  if (ms < 0) throw new Error("Tanggal akhir sebelum tanggal awal");
  return Math.floor(ms / 86_400_000) + 1;
}

// F022-lite — SKRINING KANDIDAT DETERMINISTIK DENGAN FAIRNESS GUARD.
// Hanya atribut PEKERJAAN yang relevan boleh masuk skor. Tipe input sengaja TIDAK
// memuat nama/usia/gender/agama/dll — guard berikut menolak objek yang membawa
// atribut sensitif (diuji di verify-batch9).
export const ATRIBUT_TERLARANG = [
  "nama", "name", "usia", "umur", "age", "gender", "jenisKelamin", "agama", "religion",
  "suku", "ethnicity", "hijab", "statusPerkawinan", "maritalStatus", "photo",
] as const;

export type ScreeningInput = {
  yearsExperience: number;
  certifications: string[]; // daftar sertifikasi pekerjaan relevan
  languages: string[]; // subset: "ar" | "en" (bahasa operasional jamaah)
};

export type ScreeningResult = { skor: number; faktor: { nama: string; poin: number; detail: string }[] };

export function skoringKandidat(input: ScreeningInput): ScreeningResult {
  // Fairness guard: tolak bila objek membawa atribut terlarang (mis. dari spread).
  for (const k of Object.keys(input as Record<string, unknown>)) {
    if ((ATRIBUT_TERLARANG as readonly string[]).includes(k)) {
      throw new Error(`FAIRNESS GUARD: atribut "${k}" tidak boleh dipakai dalam skoring`);
    }
  }
  const faktor: ScreeningResult["faktor"] = [];
  // Bobot TERBUKA: pengalaman 40 · sertifikasi 30 · bahasa 30 (total 100).
  const poinPengalaman = Math.round(Math.min(input.yearsExperience, 10) / 10 * 40);
  faktor.push({
    nama: "Pengalaman",
    poin: poinPengalaman,
    detail: `${input.yearsExperience} th (dipeta 10 th maks) × 40 — bobot terbuka`,
  });
  const poinSertifikasi = Math.min(input.certifications.length * 10, 30);
  faktor.push({
    nama: "Sertifikasi relevan",
    poin: poinSertifikasi,
    detail: `${input.certifications.length} sertifikasi × 10 (maks 30)`,
  });
  const ar = input.languages.includes("ar");
  const en = input.languages.includes("en");
  const poinBahasa = ar && en ? 30 : ar ? 22 : en ? 14 : 0;
  faktor.push({
    nama: "Bahasa operasional",
    poin: poinBahasa,
    detail: `AR+EN 30 · AR 22 · EN 14 — dibutuhkan melayani jamaah`,
  });
  const skor = poinPengalaman + poinSertifikasi + poinBahasa;
  return { skor, faktor };
}

// ---------------------------------------------------------------------------
// ADR-042 — CRM: win/loss per sumber & aging pipeline
// ---------------------------------------------------------------------------
export type WinLossRow = {
  source: string;
  konversi: number;
  hilang: number;
  berjalan: number;
  rate: number | null; // null bila tidak ada keputusan (hindari 0/0)
};

export function winLossPerSumber(
  leads: { source: string; status: string }[]
): WinLossRow[] {
  const sumber = [...new Set(leads.map((l) => l.source))].sort();
  return sumber.map((source) => {
    const set = leads.filter((l) => l.source === source);
    const konversi = set.filter((l) => l.status === "konversi").length;
    const hilang = set.filter((l) => l.status === "hilang").length;
    const berjalan = set.filter((l) => !["konversi", "hilang"].includes(l.status)).length;
    const diputus = konversi + hilang;
    return {
      source,
      konversi,
      hilang,
      berjalan,
      rate: diputus > 0 ? konversi / diputus : null,
    };
  });
}

// Aging pipeline: lead aktif tanpa aktivitas terbuka & tak disentuh > X hari.
export function leadStagnan(
  leads: { id: number; updatedAt: Date; status: string }[],
  aktivitasTerbukaPerLead: Map<number, number>,
  hari: number,
  hariIni: Date
): number[] {
  const batas = hariIni.getTime() - hari * 86_400_000;
  return leads
    .filter((l) => !["konversi", "hilang"].includes(l.status))
    .filter((l) => l.updatedAt.getTime() < batas)
    .filter((l) => (aktivitasTerbukaPerLead.get(l.id) ?? 0) === 0)
    .map((l) => l.id);
}

// ---------------------------------------------------------------------------
// ADR-043 — RENCANA KERJA TAHUNAN: lensa PESTEL bobot terbuka
// ---------------------------------------------------------------------------
export const LENS_AKURAN = ["politik", "ekonomi", "sosial", "teknologi", "lingkungan", "legal"] as const;
export type LensKategori = (typeof LENS_AKURAN)[number];

// Skor lingkungan usaha = Σ(weight × score) / 100 → 1.0–5.0 (2 desimal).
// Berkebalikan dengan skor industri yang bobotnya rahasia: DI SINI bobotnya
// milik tenant sendiri dan WAJIB total 100 (divalidasi server).
export function skorLensa(lenses: { category: string; weight: number; score: number }[]): {
  skor: number;
  totalWeight: number;
  valid: boolean;
} {
  const totalWeight = lenses.reduce((s, l) => s + l.weight, 0);
  const valid = totalWeight === 100 && lenses.every((l) => l.weight >= 0 && l.score >= 1 && l.score <= 5);
  const skor = valid ? Math.round(lenses.reduce((s, l) => s + l.weight * l.score, 0)) / 100 : NaN;
  return { skor, totalWeight, valid };
}

// Capaian target bulanan: aktual dari receipt (non-reversed) per bulan vs target plan.
export function capaianBulanan(
  targets: { month: number; revenueTargetAmount: number }[],
  aktualPerBulan: Map<number, number>
): { month: number; target: number; aktual: number; capaianPersen: number | null }[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
    const t = targets.filter((x) => x.month === m).reduce((s, x) => s + x.revenueTargetAmount, 0);
    const a = aktualPerBulan.get(m) ?? 0;
    return { month: m, target: t, aktual: a, capaianPersen: t > 0 ? Math.round((a / t) * 1000) / 10 : null };
  });
}
