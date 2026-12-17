// ===== Batch 4.5 — ENGINE 5.1: Policy & Compliance Engine =====
// Aturan disimpan bersumber + berversi (lihat prisma schema PolicyItem).
// TIDAK ADA aturan regulasi yang dikeraskan di kode — modul lain merujuk versi kebijakan.
// Entri demo bersifat CONTOH SINTETIS untuk menguji mesin, bukan rujukan hukum sungguhan.

export type PolicyLike = {
  code: string;
  title: string;
  jurisdiction: string;
  category: string;
  version: string;
  effectiveFrom: Date;
  effectiveUntil: Date | null;
  nextReviewAt: Date | null;
  status: string;
  sourceVerifiedAt: Date | null;
};

// Status efektif dihitung dari tanggal — deterministik, bisa diuji.
export function statusEfektif(p: PolicyLike, today: Date): {
  code: "berlaku" | "akan_berlaku" | "kedaluwarsa" | "perlu_review" | "dicabut";
  label: string;
  tone: string;
} {
  if (p.status === "dicabut") return { code: "dicabut", label: "Dicabut", tone: "bg-slate-200 text-slate-600 ring-slate-300" };
  if (p.effectiveUntil && today > p.effectiveUntil) return { code: "kedaluwarsa", label: "Kedaluwarsa", tone: "bg-rose-100 text-rose-700 ring-rose-200" };
  if (today < p.effectiveFrom) return { code: "akan_berlaku", label: "Akan Berlaku", tone: "bg-sky-100 text-sky-800 ring-sky-200" };
  const reviewDue = p.nextReviewAt ? today > p.nextReviewAt : false;
  if (reviewDue) return { code: "perlu_review", label: "Perlu Review", tone: "bg-amber-100 text-amber-800 ring-amber-200" };
  return { code: "berlaku", label: "Berlaku", tone: "bg-emerald-100 text-emerald-800 ring-emerald-200" };
}

// Peta dampak kategori kebijakan -> artefak yang tersentuh bila aturan berubah.
// Ini yang membuat "impact assessment" pada perubahan aturan bisa dihitung sistem.
export const DAMPAK_KATEGORI: Record<string, string[]> = {
  dokumen_jamaah: ["Checklist dokumen jamaah", "Verifikasi paspor/visa", "Halaman readiness keberangkatan"],
  operasional: ["Checklist readiness keberangkatan", "Gate H-minus", "Manifest & rooming"],
  keuangan: ["Alur invoice/pembayaran", "Rekonsiliasi & jurnal", "Laporan pajak"],
  privasi: ["Formulir consent", "Retensi dokumen vault", "Ekspor data jamaah"],
  pemasaran: ["Template broadcast", "Suppression list", "Kanal WhatsApp/email/SMS"],
};

export function labelJurisdiksi(j: string): string {
  return j === "id" ? "Indonesia" : j === "sa" ? "Arab Saudi" : "Global";
}

export function labelKategori(k: string): string {
  const map: Record<string, string> = {
    dokumen_jamaah: "Dokumen Jamaah",
    operasional: "Operasional",
    keuangan: "Keuangan",
    privasi: "Privasi & Data",
    pemasaran: "Pemasaran",
  };
  return map[k] ?? k;
}
