// F003 — Konfigurasi sistem per tenant, BERVERSI.
// Nilai efektif = versi dengan effectiveFrom terbaru yang sudah lewat (<= now).
// Koreksi tidak pernah mengubah baris lama — selalu versi baru (pola PolicyItem).
export type ConfigRow = {
  key: string;
  value: string;
  valueType: string;
  version: number;
  effectiveFrom: Date;
  note?: string | null;
  updatedByName?: string | null;
};

// Pilih versi efektif untuk satu kunci (dari baris-baris tenant tersebut).
export function versiEfektif(rows: ConfigRow[], key: string, now: Date): ConfigRow | null {
  const kandidat = rows
    .filter((r) => r.key === key && r.effectiveFrom.getTime() <= now.getTime())
    .sort((a, b) =>
      b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.version - a.version
    );
  return kandidat[0] ?? null;
}

// Nilai efektif dengan fallback bila kunci belum pernah diatur.
export function nilaiEfektif(
  rows: ConfigRow[],
  key: string,
  now: Date,
  fallback: string
): string {
  return versiEfektif(rows, key, now)?.value ?? fallback;
}

// Katalog kunci konfigurasi bawaan MHUTU (semua tenant memulai dari sini).
export const KUNCI_CONFIG: { key: string; label: string; defaultValue: string; valueType: string; desc: string }[] = [
  { key: "kurs_usd_idr", label: "Kurs USD→IDR (default)", defaultValue: "15800", valueType: "int", desc: "Dipakai modul keuangan bila tidak ada FxRate lebih baru" },
  { key: "kurs_sar_idr", label: "Kurs SAR→IDR (default)", defaultValue: "4200", valueType: "int", desc: "Dipakai pemasok bila tidak ada FxRate lebih baru" },
  { key: "pengingat_izin_hari", label: "Pengingat izin (hari)", defaultValue: "14", valueType: "int", desc: "Hari sebelum jatuh tempo izin untuk pengingat" },
  { key: "cutoff_penjualan", label: "Cutoff penjualan default (hari H-)", defaultValue: "7", valueType: "int", desc: "Batas penjualan default keberangkatan baru" },
  { key: "batas_anomali_pembayaran", label: "Jendela anomali pembayaran (hari)", defaultValue: "7", valueType: "int", desc: "Jendela deteksi pembayaran ganda per booking" },
  { key: "zona_waktu_operasi", label: "Zona waktu operasi", defaultValue: "Asia/Jakarta", valueType: "text", desc: "Acuan tanggal gate & jadwal broadcast" },
  // Batch 6 (ADR-030) — adapter notifikasi; "none" = dry-run (tidak mengirim)
  { key: "notif_email_adapter", label: "Adapter email", defaultValue: "none", valueType: "text", desc: "none (dry-run) | smtp | http — kredensial di env server, bukan di sini" },
  { key: "notif_wa_adapter", label: "Adapter WhatsApp", defaultValue: "none", valueType: "text", desc: "none (dry-run) | http — gateway WA via webhook env server" },
  // Batch 10 (ADR-045) — jendela retensi data siklus-hidup (hari); audit & jurnal TIDAK termasuk (immutable)
  { key: "retensi_outbox_hari", label: "Retensi outbox (hari)", defaultValue: "180", valueType: "int", desc: "Outbox delivered/dead_letter lebih tua dari jendela ini kandidat purge cron" },
  { key: "retensi_otp_hari", label: "Retensi OTP portal (hari)", defaultValue: "90", valueType: "int", desc: "PortalOtp kedaluwarsa/konsumsi lebih tua dari jendela ini kandidat purge" },
  { key: "retensi_notifikasi_hari", label: "Retensi notifikasi terbaca (hari)", defaultValue: "365", valueType: "int", desc: "Notifikasi in-app yang sudah dibaca lebih tua dari jendela ini kandidat purge" },
];
