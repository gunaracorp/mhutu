// Batch 6 (ADR-028/030) — Kriptografi terkendali untuk OTP notifikasi.
// AES-256-GCM: kunci diturunkan dari OTP_SECRET (fallback VAULT_SECRET) via scrypt
// dengan salt statis per-domain. Nilai terenkripsi HANYA untuk pengiriman adapter
// dan tampilan kotak demo — verifikasi tetap memakai sha256(salt|kode) timing-safe.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";

const SALT_KUNCI = "mhutu-otp-kunci-v1";

function kunciOtp(): Buffer {
  const rahasia = process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, SALT_KUNCI, 32);
}

// Enkripsi: output "v1.<iv-hex>.<tag-hex>.<cipher-hex>" (self-contained).
export function enkripsiOtp(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", kunciOtp(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${iv.toString("hex")}.${cipher.getAuthTag().toString("hex")}.${enc.toString("hex")}`;
}

export function dekripsiOtp(payload: string): string | null {
  try {
    const [v, ivHex, tagHex, dataHex] = payload.split(".");
    if (v !== "v1" || !ivHex || !tagHex || !dataHex) return null;
    const decipher = createDecipheriv("aes-256-gcm", kunciOtp(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
  } catch {
    return null; // tag tidak cocok / payload rusak → tolak tanpa melempar
  }
}

export function hashKode(salt: string, kode: string): string {
  return createHash("sha256").update(`${salt}|${kode}`).digest("hex");
}

// Perbandingan timing-safe untuk string hex berpanjang sama.
export function samaTimingSafe(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

export function saltAcak(): string {
  return randomBytes(8).toString("hex"); // 16 hex karakter
}
