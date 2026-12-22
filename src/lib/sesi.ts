// ============================================================
// Batch 14 (ADR-051) — Sesi signed-token server-side.
// Cookie = "v1.<token-256bit>.<HMAC-SHA256>" — bukan lagi id pengguna
// mentah (fail-closed terhadap cookie lama / palsu). Token asli TIDAK
// PERNAH disimpan: DB menyimpan sha256(token) + metadata perangkat
// sehingga "daftar perangkat aktif" dan pencabutan server-side
// (revokedAt) mungkin dilakukan. Rotasi token dilakukan saat
// kredensial berubah (ganti sandi), selaras OWASP Session Management.
// Kripto murni Node — tanpa dependensi baru (konvensi proyek).
// ============================================================
import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";

// Nama cookie dipertahankan dari batch sebelumnya (kompatibilitas dokumen & uji).
export const SESSION_COOKIE = "mhutu_demo_session";

const SALT_KUNCI_SESI = "mhutu-sesi-kunci-v1";
const VERSI_TOKEN = "v1";
const DOMEN_HMAC = "mhutu-sesi-v1|";
const UMAUR_SESI_MS = 12 * 60 * 60 * 1000; // 12 jam — sama dengan masa lalu (maxAge cookie)
const JEDA_LAST_SEEN_MS = 60 * 1000; // throttle tulis lastSeenAt (1 tulisan/menit/sesi)

export type Role = "DIREKTUR" | "FINANCE" | "SALES" | "OPERASIONAL" | "KEPATUHAN";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  tenantId: number;
  tenantName: string;
  mustChangePassword: boolean;
  // Batch 14 (ADR-051) — identitas sesi aktif (untuk daftar perangkat & rotasi)
  sesiId: number;
  sesiPrefix: string;
};

export type InfoSesi = {
  sesiId: number;
  publicId: string;
  tokenPrefix: string;
};

// Kunci HMAC diturunkan scrypt dari SESSION_SECRET (fallback OTP_SECRET lalu
// VAULT_SECRET) — pola identik kripto.ts ADR-028.
function kunciSesi(): Buffer {
  const rahasia =
    process.env.SESSION_SECRET || process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, SALT_KUNCI_SESI, 32);
}

// Token 256-bit acak, hex 64 karakter.
export function tokenBaru(): string {
  return randomBytes(32).toString("hex");
}

// HMAC-SHA256 atas token — tanda tangan yang tidak dapat dipalsukan tanpa rahasia.
export function tandaiToken(token: string): string {
  return createHmac("sha256", kunciSesi()).update(DOMEN_HMAC + token).digest("hex");
}

// sha256(token) — satu-satunya bentuk token yang tersimpan di DB.
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Nilai cookie: "v1.<token>.<hmac>".
export function formatNilaiCookie(token: string): string {
  return `${VERSI_TOKEN}.${token}.${tandaiToken(token)}`;
}

// Perbandingan timing-safe untuk string hex.
function samaHex(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

// Validasi & ekstrak token dari nilai cookie. Format lain (termasuk cookie
// legacy berisi id numerik) DITOLAK — fail-closed.
export function tokenDariNilai(nilai: string | undefined | null): string | null {
  if (!nilai) return null;
  const bagian = nilai.split(".");
  if (bagian.length !== 3) return null;
  const [v, token, mac] = bagian;
  if (v !== VERSI_TOKEN) return null;
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  if (!/^[0-9a-f]{64}$/.test(mac)) return null;
  if (!samaHex(mac, tandaiToken(token))) return null;
  return token;
}

// Label perangkat ramah dari User-Agent (tanpa dependensi; urutan deteksi
// disengaja: Edge sebelum Chrome, dsb.).
export function labelPerangkat(ua: string | null | undefined): string {
  if (!ua || !ua.trim()) return "Perangkat tidak dikenal";
  const s = ua.slice(0, 250);
  const peramban = s.includes("Edg/")
    ? "Edge"
    : s.includes("OPR/") || s.includes("Opera")
      ? "Opera"
      : s.includes("Firefox/")
        ? "Firefox"
        : s.includes("Chrome/") && !s.includes("Chromium")
          ? "Chrome"
          : s.includes("Chromium")
            ? "Chromium"
            : s.includes("Safari/") && (s.includes("iPhone") || s.includes("iPad") || s.includes("Macintosh"))
              ? "Safari"
              : s.startsWith("curl/") || s.includes("curl/")
                ? "curl"
                : s.includes("Postman")
                  ? "Postman"
                  : s.includes("bot") || s.includes("Bot")
                    ? "Bot"
                    : "Peramban lain";
  const os = s.includes("Windows")
    ? "Windows"
    : s.includes("iPhone")
      ? "iPhone"
      : s.includes("iPad")
        ? "iPad"
        : s.includes("Android")
          ? "Android"
          : s.includes("Macintosh") || s.includes("Mac OS")
            ? "macOS"
            : s.includes("CrOS")
              ? "ChromeOS"
              : s.includes("Linux") || s.includes("X11")
                ? "Linux"
                : "OS tidak dikenal";
  return `${peramban} · ${os}`;
}

// Terbitkan cookie sesi (dipanggil dari server action login).
export async function terbitkanCookieSesi(nilai: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, nilai, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: UMAUR_SESI_MS / 1000,
    // Bendera Secure diaktifkan bila ingress berjalan di belakang TLS (produksi).
    secure: process.env.COOKIE_SECURE === "1",
  });
}

export async function hapusCookieSesi(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

// Buat sesi baru + event audit SESSION_CREATED. Mengembalikan token MENTAH
// sekali ini saja (untuk cookie) — sesudah ini DB hanya memegang hash-nya.
export async function buatSesi(
  user: { id: number; tenantId: number; name: string; role: string; publicId: string },
  opts: { loginVia?: "password" | "totp" | "kode_cadangan"; userAgent?: string | null } = {},
): Promise<{ token: string; nilai: string; sesi: InfoSesi }> {
  const token = tokenBaru();
  const row = await db.userSession.create({
    data: {
      tenantId: user.tenantId,
      userId: user.id,
      tokenHash: hashToken(token),
      tokenPrefix: token.slice(0, 12),
      expiresAt: new Date(Date.now() + UMAUR_SESI_MS),
      userAgent: (opts.userAgent ?? "").slice(0, 250) || null,
      loginVia: opts.loginVia ?? "password",
    },
    select: { id: true, publicId: true, tokenPrefix: true },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "SESSION_CREATED",
    subjectType: "Session",
    subjectId: row.publicId,
    summary: `Sesi signed-token dibuat untuk ${opts.loginVia === "totp" ? "masuk MFA TOTP" : opts.loginVia === "kode_cadangan" ? "masuk kode cadangan MFA" : "masuk kata sandi"} — token hash-only di DB`,
    meta: { prefix: row.tokenPrefix, perangkat: labelPerangkat(opts.userAgent) },
  });
  return { token, nilai: formatNilaiCookie(token), sesi: { sesiId: row.id, publicId: row.publicId, tokenPrefix: row.tokenPrefix } };
}

// Baca sesi dari cookie: validasi HMAC → sha256 → baris sesi → user & tenant.
// Semua kegagalan (format, tanda tangan, dicabut, kedaluwarsa, tenant suspend)
// mengembalikan null — fail-closed.
export async function bacaSesi(): Promise<{ user: SessionUser; sesi: InfoSesi } | null> {
  const store = await cookies();
  const token = tokenDariNilai(store.get(SESSION_COOKIE)?.value);
  if (!token) return null;

  const row = await db.userSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: { tenant: true } } },
  });
  if (!row || row.revokedAt || row.expiresAt <= new Date()) return null;
  if (row.user.tenant.status === "suspended") return null;

  // Throttle lastSeenAt — 1 tulisan per menit per sesi (hemat tulisan SQLite).
  if (Date.now() - row.lastSeenAt.getTime() > JEDA_LAST_SEEN_MS) {
    await db.userSession.update({ where: { id: row.id }, data: { lastSeenAt: new Date() } });
  }

  return {
    user: {
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      role: row.user.role as Role,
      tenantId: row.user.tenantId,
      tenantName: row.user.tenant.name,
      mustChangePassword: row.user.mustChangePassword,
      sesiId: row.id,
      sesiPrefix: row.tokenPrefix,
    },
    sesi: { sesiId: row.id, publicId: row.publicId, tokenPrefix: row.tokenPrefix },
  };
}

// Cabut satu sesi milik pengguna (verifikasi kepemilikan WAJIB — anti-IDOR).
export async function cabutSatuanSesi(
  userId: number,
  sesiPublicId: string,
  actor: { tenantId: number; name: string; role: string },
  alasan = "cabut_satuan",
): Promise<boolean> {
  const row = await db.userSession.findUnique({ where: { publicId: sesiPublicId } });
  if (!row || row.userId !== userId) return false;
  if (row.revokedAt) return true;
  await db.userSession.update({
    where: { id: row.id },
    data: { revokedAt: new Date(), revokedReason: alasan },
  });
  await logAudit(db, {
    tenantId: actor.tenantId,
    actorName: actor.name,
    actorRole: actor.role,
    actionCode: "SESSION_REVOKED",
    subjectType: "Session",
    subjectId: row.publicId,
    summary: `Sesi dicabut (alasan: ${alasan}) — perangkat ${labelPerangkat(row.userAgent)}`,
    meta: { prefix: row.tokenPrefix, alasan },
  });
  return true;
}

// Cabut SEMUA sesi aktif pengguna KECUALI sesiId yang diberikan (null = semua).
export async function cabutSesiLainnya(
  userId: number,
  kecualiSesiId: number | null,
  actor: { tenantId: number; name: string; role: string },
  alasan = "cabut_lainnya",
): Promise<number> {
  const where = {
    userId,
    revokedAt: null,
    ...(kecualiSesiId != null ? { id: { not: kecualiSesiId } } : {}),
  };
  const target = await db.userSession.findMany({ where, select: { id: true, publicId: true, tokenPrefix: true, userAgent: true } });
  if (target.length === 0) return 0;
  const now = new Date();
  await db.userSession.updateMany({
    where: { id: { in: target.map((t) => t.id) } },
    data: { revokedAt: now, revokedReason: alasan },
  });
  await logAudit(db, {
    tenantId: actor.tenantId,
    actorName: actor.name,
    actorRole: actor.role,
    actionCode: "SESSION_REVOKED_OTHERS",
    subjectType: "User",
    subjectId: String(userId),
    summary: `${target.length} sesi perangkat lain dicabut (alasan: ${alasan})`,
    meta: { jumlah: target.length, alasan },
  });
  return target.length;
}

// Rotasi token sesi saat ini (kredensial berubah): token lama mati di DB,
// token baru bertanda tangan diterbitkan untuk perangkat yang sama.
export async function rotasiSesi(
  sesiId: number,
  actor: { tenantId: number; name: string; role: string },
): Promise<string | null> {
  const row = await db.userSession.findUnique({ where: { id: sesiId } });
  if (!row || row.revokedAt || row.expiresAt <= new Date()) return null;
  const token = tokenBaru();
  await db.userSession.update({
    where: { id: sesiId },
    data: {
      tokenHash: hashToken(token),
      tokenPrefix: token.slice(0, 12),
      lastSeenAt: new Date(),
    },
  });
  await logAudit(db, {
    tenantId: actor.tenantId,
    actorName: actor.name,
    actorRole: actor.role,
    actionCode: "SESSION_ROTATED",
    subjectType: "Session",
    subjectId: row.publicId,
    summary: "Token sesi dirotasi — token lama tidak berlaku, perangkat ini tetap masuk",
    meta: { prefix: row.tokenPrefix, prefixBaru: token.slice(0, 12) },
  });
  return formatNilaiCookie(token);
}

// Daftar perangkat aktif untuk halaman keamanan (maksimal 20, terbaru dipakai).
export async function daftarSesiAktif(userId: number) {
  return db.userSession.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
    take: 20,
    select: { id: true, publicId: true, tokenPrefix: true, createdAt: true, lastSeenAt: true, expiresAt: true, userAgent: true, loginVia: true },
  });
}
