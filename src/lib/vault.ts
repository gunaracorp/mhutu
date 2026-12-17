// MHUTU — Brankas dokumen (Batch 2)
// Berkas disimpan di luar folder publik (vault-demo/). Unduhan hanya lewat
// tautan bertanda tangan HMAC + kedaluwarsa (signed URL) — lihat ADR-008.
// Produksi: object storage privat + KMS + antivirus sungguhan.
import { createHmac, timingSafeEqual } from "crypto";
import path from "path";

export const VAULT_ROOT = path.join(process.cwd(), "vault-demo");
export const VAULT_SECRET = process.env.VAULT_SECRET ?? "mhutu-demo-vault-secret-2026";
export const VAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB per berkas (demo)

export const VAULT_MIME_EXT: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
};

export function tandaTangan(id: number, exp: number): string {
  return createHmac("sha256", VAULT_SECRET).update(`${id}:${exp}`).digest("hex").slice(0, 32);
}

export function tautanAman(id: number, detik = 300): string {
  const exp = Math.floor(Date.now() / 1000) + detik;
  return `/api/vault/${id}?exp=${exp}&sig=${tandaTangan(id, exp)}`;
}

export function verifikasiTautan(id: number, exp: string, sig: string): boolean {
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum * 1000 < Date.now()) return false;
  const a = Buffer.from(tandaTangan(id, expNum));
  const b = Buffer.from(String(sig));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// Sniff magic bytes — MIME deklarasikan header tidak dipercaya.
export function deteksiMime(buf: Buffer): string | null {
  if (buf.length >= 4 && buf.subarray(0, 4).toString("hex") === "25504446") return "application/pdf"; // %PDF
  if (buf.length >= 8 && buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  return null;
}

// Stub antivirus demo: mengenali berkas uji EICAR standar.
export function containsEicarSignature(buf: Buffer): boolean {
  return buf.toString("latin1").includes("EICAR-STANDARD-ANTIVIRUS-TEST-FILE");
}
