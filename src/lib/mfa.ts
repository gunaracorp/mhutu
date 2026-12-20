// ============================================================
// Batch 11 (ADR-047) — MFA TOTP + Kebijakan Kata Sandi (P23)
// ============================================================
// TOTP implementasi RFC 6238 MURNI Node crypto (HMAC-SHA-1, langkah 30 dtk,
// 6 digit) — TANPA dependensi baru, tanpa jaringan. Secret disimpan TERENKRIPSI
// (AES-256-GCM via kripto.ts, kunci OTP_SECRET) — tidak pernah plaintext di DB.
// Semua fungsi keputusan MURNI + mirrorable di scripts/verify-batch11.mjs,
// mengikuti pola src/lib/otp.ts.
//
// Kebijakan kata sandi P23 (blueprint §10): panjang ≥ 10, huruf besar + kecil +
// digit, ≤ 128, tidak boleh memuat email/nama (case-insensitive), tidak boleh
// sama dengan sandi lama yang aktif (verifikasi scrypt oleh caller). Riwayat
// sandi (3 terakhir) dicegah lewat tabel PasswordHistory.
import { createHash, createHmac, randomBytes, scryptSync } from "crypto";
import { enkripsiOtp, dekripsiOtp, samaTimingSafe } from "./kripto";

// ===== Konstanta baku TOTP (RFC 6238 + Google Authenticator kompatibel) =====
export const TOTP_LANGKAH_DETIK = 30;
export const TOTP_DIGIT = 6;
export const TOTP_JENDELA = 1; // ±1 langkah (30 dtk sebelum/sesudah) — praktik umum
export const MFA_MAKS_PERCOBAAN = 5; // percobaan verifikasi per jendela rate-limit
export const KODE_CADANGAN_JUMLAH = 8;

// ===== Base32 (RFC 4648, tanpa padding) — encoding secret TOTP =====
const ALFABET32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let nilai = 0;
  let out = "";
  for (const byte of buf) {
    nilai = (nilai << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALFABET32[(nilai >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALFABET32[(nilai << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let nilai = 0;
  const out: number[] = [];
  for (const c of clean) {
    const idx = ALFABET32.indexOf(c);
    if (idx < 0) continue;
    nilai = (nilai << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((nilai >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ===== Secret & URI provisioning =====
export function buatSecretTotp(): string {
  // 20 byte = 160 bit entropi (rekomendasi RFC 4226 §4)
  return base32Encode(randomBytes(20));
}

export function uriOtpauth(email: string, secretBase32: string): string {
  const label = encodeURIComponent(`MHUTU:${email}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=MHUTU&algorithm=SHA1&digits=${TOTP_DIGIT}&period=${TOTP_LANGKAH_DETIK}`;
}

// Enkripsi secret at-rest (AES-256-GCM, kunci dari OTP_SECRET — tanpa env baru).
export function enkripsiSecretTotp(secretBase32: string): string {
  return enkripsiOtp(secretBase32);
}
export function dekripsiSecretTotp(payload: string): string | null {
  return dekripsiOtp(payload);
}

// ===== HOTP / TOTP inti (RFC 4226 §5.3 + RFC 6238) =====
export function hotp(secretBase32: string, counter: number, digit = TOTP_DIGIT): string {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(bin % 10 ** digit).padStart(digit, "0");
}

export function counterTotp(now: Date): number {
  return Math.floor(now.getTime() / 1000 / TOTP_LANGKAH_DETIK);
}

// Kode yang valid pada waktu `now` (jendela 0) — dipakai uji & mirror.
export function kodeTotpSaatIni(secretBase32: string, now: Date): string {
  return hotp(secretBase32, counterTotp(now));
}

export type HasilVerifikasiTotp =
  | { ok: true; langkah: number; kode: string }
  | { ok: false; alasan: "format" | "tidak_cocok" | "replay" };

// Verifikasi TOTP dengan jendela ±TOTP_JENDELA + proteksi replay:
// kode pada langkah yang SUDAH dipakai (disimpan lastStep/lastCode) ditolak
// walau cocok — penyerang yang menyadap kode tidak bisa memakainya dua kali.
export function verifikasiTotp(
  secretBase32: string,
  kodeInput: string,
  now: Date,
  dipakai: { langkah: number; kode: string } | null
): HasilVerifikasiTotp {
  const kode = String(kodeInput ?? "").trim();
  if (!/^\d{6}$/.test(kode)) return { ok: false, alasan: "format" };
  const ctr = counterTotp(now);
  for (let drift = -TOTP_JENDELA; drift <= TOTP_JENDELA; drift++) {
    const langkah = ctr + drift;
    const kandidat = hotp(secretBase32, langkah);
    if (samaTimingSafe(kandidat, kode)) {
      if (dipakai && dipakai.langkah === langkah && samaTimingSafe(dipakai.kode, kode)) {
        return { ok: false, alasan: "replay" };
      }
      return { ok: true, langkah, kode };
    }
  }
  return { ok: false, alasan: "tidak_cocok" };
}

// ===== Kode cadangan (backup codes) — 8 kode sekali-pakai, hash tersimpan =====
export function buatKodeCadangan(jumlah = KODE_CADANGAN_JUMLAH): string[] {
  const kode: string[] = [];
  for (let i = 0; i < jumlah; i++) {
    // Format XXXX-XXXX (Crockford-ish: tanpa 0/O/1/I agar tidak ambigu saat dibaca)
    const abjad = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let j = 0; j < 8; j++) s += abjad[randomIntBatas(abjad.length)];
    kode.push(`${s.slice(0, 4)}-${s.slice(4)}`);
  }
  return kode;
}

function randomIntBatas(batas: number): number {
  // sampling bebas-bias kecil (rejection sampling) di atas randomBytes
  const max = Math.floor(256 / batas) * batas;
  for (;;) {
    const b = randomBytes(1)[0];
    if (b < max) return b % batas;
  }
}

export function hashKodeCadangan(salt: string, kode: string): string {
  return createHash("sha256").update(`backup|${salt}|${kode.toUpperCase().trim()}`).digest("hex");
}

// Cocokkan kode cadangan input terhadap daftar baris {salt, codeHash, usedAt}.
// Kode yang sudah dipakai (usedAt != null) TIDAK bisa dipakai lagi.
export function cocokkanKodeCadangan(
  baris: { salt: string; codeHash: string; usedAt: Date | null }[],
  kodeInput: string
): { ok: boolean; rowId: number | null } {
  const kode = String(kodeInput ?? "").toUpperCase().trim();
  if (!/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(kode)) return { ok: false, rowId: null };
  for (const b of baris) {
    if (b.usedAt) continue;
    if (samaTimingSafe(b.codeHash, hashKodeCadangan(b.salt, kode))) {
      return { ok: true, rowId: (b as unknown as { id: number }).id ?? null };
    }
  }
  return { ok: false, rowId: null };
}

// ===== P23 — Kebijakan kata sandi (fungsi murni, mirrorable) =====
export const SANDI_MIN_PANJANG = 10;
export const SANDI_MAX_PANJANG = 128;

export type HasilKebijakan = {
  ok: boolean;
  masalah: string[]; // pesan Indonesia, urutan deterministik
  skor: number; // 0..4 (panjang≥10, panjang≥14, besar+kecil, digit)
};

export function evaluasiKebijakanKataSandi(
  sandi: string,
  konteks: { email?: string; nama?: string } = {}
): HasilKebijakan {
  const masalah: string[] = [];
  const s = String(sandi ?? "");
  if (s.length < SANDI_MIN_PANJANG) masalah.push(`minimal ${SANDI_MIN_PANJANG} karakter`);
  if (s.length > SANDI_MAX_PANJANG) masalah.push(`maksimal ${SANDI_MAX_PANJANG} karakter`);
  if (!/[A-Z]/.test(s)) masalah.push("wajib ada huruf besar");
  if (!/[a-z]/.test(s)) masalah.push("wajib ada huruf kecil");
  if (!/\d/.test(s)) masalah.push("wajib ada angka");
  const lokal = (konteks.email ?? "").split("@")[0]?.toLowerCase() ?? "";
  if (lokal.length >= 3 && s.toLowerCase().includes(lokal)) masalah.push("tidak boleh memuat email");
  const nama = (konteks.nama ?? "").toLowerCase();
  if (nama.length >= 4 && nama.split(/\s+/).some((w) => w.length >= 4 && s.toLowerCase().includes(w))) {
    masalah.push("tidak boleh memuat nama");
  }
  let skor = 0;
  if (s.length >= SANDI_MIN_PANJANG) skor++;
  if (s.length >= 14) skor++;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) skor++;
  if (/\d/.test(s)) skor++;
  return { ok: masalah.length === 0, masalah, skor };
}

// ===== Hash sandi — scrypt (N=16384, p=1, keylen 32) + salt per-pengguna =====
export function hashKataSandi(sandi: string, saltHex: string): string {
  return scryptSync(String(sandi), `mhutu-sandi|${saltHex}`, 32).toString("hex");
}

export function saltSandiBaru(): string {
  return randomBytes(16).toString("hex"); // 32 hex char
}

export function verifikasiKataSandi(sandiInput: string, saltHex: string, hashTersimpan: string): boolean {
  const hitung = hashKataSandi(String(sandiInput ?? ""), saltHex);
  return samaTimingSafe(hitung, String(hashTersimpan ?? ""));
}
