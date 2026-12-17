// Batch 4.5 — konstanta client-safe untuk UI Tanya Data (tanpa dependensi server).
// Logika jawaban tetap di src/lib/tanya.ts (server-only, tenant-scoped).
export type JawabanTampilan = {
  intent: string | null;
  jawaban: string;
  angka: Array<{ label: string; nilai: string }>;
  sitasi: Array<{ label: string; publicId: string; href: string }>;
  batas: string;
  ditolakPeran?: boolean;
};

export const CONTOH_PERTANYAAN: string[] = [
  "Berapa jumlah jamaah aktif?",
  "Berapa booking yang menunggu pembayaran?",
  "Berapa total piutang belum lunas?",
  "Berapa kas masuk terekonsiliasi?",
  "Kapan keberangkatan berikutnya?",
  "Ada berapa kasus terbuka?",
  "Pesanan pemasok mana yang bermasalah?",
  "Berapa komisi yang belum dibayar?",
  "Dokumen jamaah apa yang belum terverifikasi?",
  "Berapa lead baru yang belum dihubungi?",
];
