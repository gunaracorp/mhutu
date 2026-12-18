// Batch 6 (ADR-028) — Mesin OTP portal jamaah/agen.
// Aturan ketat di server: 6 digit, single-use, TTL 5 menit, maks 3 percobaan
// verifikasi, rate limit maks 3 permintaan per subjek per 10 menit.
// Fungsi murni dipisah agar bisa di-mirror di scripts/verify-batch6.mjs.
import { randomInt } from "crypto";
import { hashKode, samaTimingSafe, saltAcak } from "./kripto";

export const OTP_TTL_MENIT = 5;
export const OTP_MAKS_PERCOBAAN = 3;
export const OTP_MAKS_KIRIM_PER_JENDELA = 3;
export const OTP_JENDELA_MENIT = 10;

// Kode 6 digit tanpa nol depan (100000–999999) — hindari ambiguitas padding.
export function buatKodeOtp(): string {
  return String(randomInt(100000, 1000000));
}

export function kedaluwarsaOtp(now: Date): Date {
  return new Date(now.getTime() + OTP_TTL_MENIT * 60 * 1000);
}

// Rate limit pengiriman: hitung OTP yang diterbitkan untuk subjek sama dalam jendela.
export function bolehKirimOtp(jumlahTerbitDalamJendela: number): boolean {
  return jumlahTerbitDalamJendela < OTP_MAKS_KIRIM_PER_JENDELA;
}

export type StatusOtp = "AKTIF" | "TERKUNCI" | "KEDALUWARSA" | "TERPAKAI" | "TIDAK_ADA";

// Status deterministik satu baris OTP pada waktu tertentu (mirrorable).
export function statusOtp(
  row: { attempts: number; expiresAt: Date; consumedAt: Date | null } | null,
  now: Date
): StatusOtp {
  if (!row) return "TIDAK_ADA";
  if (row.consumedAt) return "TERPAKAI";
  if (row.attempts >= OTP_MAKS_PERCOBAAN) return "TERKUNCI";
  if (row.expiresAt.getTime() <= now.getTime()) return "KEDALUWARSA";
  return "AKTIF";
}

// Verifikasi: hanya AKTIF + hash cocok (timing-safe). Baris TERKUNCI ditolak
// walau kode benar (proteksi brute force). Caller menambah attempts pada hasil salah.
export function verifikasiKodeOtp(
  row: { salt: string; otpHash: string; attempts: number; expiresAt: Date; consumedAt: Date | null },
  kodeInput: string,
  now: Date
): { ok: boolean; alasan: StatusOtp | "KODE_SALAH" } {
  const st = statusOtp(row, now);
  if (st !== "AKTIF") return { ok: false, alasan: st };
  const cocok = samaTimingSafe(row.otpHash, hashKode(row.salt, kodeInput));
  return cocok ? { ok: true, alasan: "AKTIF" } : { ok: false, alasan: "KODE_SALAH" };
}

// Mask nomor HP: +62 812-3456-7890 → +62 812-****-90 (pertahankan 4 depan & 2 akhir).
export function maskNomor(phone: string | null | undefined): string {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.length < 6) return "***";
  const depan = d.slice(0, Math.min(6, d.length - 2));
  const akhir = d.slice(-2);
  return `${depan}${"*".repeat(Math.max(4, d.length - 8))}${akhir}`;
}

export { hashKode, samaTimingSafe, saltAcak };
