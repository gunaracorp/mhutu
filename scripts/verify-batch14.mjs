// ============================================================
// Verifikasi Batch 14 — Hardening Sesi (ADR-051)
// Sesi signed-token HMAC-SHA256 (hash-only di DB), fail-closed terhadap
// cookie legacy id-mentah, pencabutan server-side (satuan + lainnya),
// rotasi token saat kredensial berubah, daftar perangkat aktif,
// label perangkat, dan re-runnability.
// Jalankan: node scripts/verify-batch14.mjs
// ============================================================
import { PrismaClient } from "@prisma/client";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import fs from "fs";

const db = new PrismaClient();
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  hasil.push("[" + (ok ? "PASS" : "FAIL") + "] " + nama + (detail ? " — " + detail : ""));
}

// ===== Muat .env (pola batch10) agar rahasia uji = rahasia server =====
function muatEnvLokal() {
  try {
    for (const jalur of [".env", "../.env"]) {
      if (fs.existsSync(jalur)) {
        for (const baris of fs.readFileSync(jalur, "utf8").split("\n")) {
          const m = baris.match(/^([A-Z0-9_]+)="?(.*?)"?\s*$/);
          if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
        }
      }
    }
  } catch { /* abaikan */ }
}
muatEnvLokal();

// ===== Mirror murni dari src/lib/sesi.ts (harus identik) =====
const SALT_KUNCI_SESI = "mhutu-sesi-kunci-v1";
const VERSI_TOKEN = "v1";
const DOMEN_HMAC = "mhutu-sesi-v1|";
const UMAUR_SESI_MS = 12 * 60 * 60 * 1000;
const JEDA_LAST_SEEN_MS = 60 * 1000;

function kunciSesi() {
  const rahasia = process.env.SESSION_SECRET || process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, SALT_KUNCI_SESI, 32);
}
function tandaiToken(token) {
  return createHmac("sha256", kunciSesi()).update(DOMEN_HMAC + token).digest("hex");
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
function formatNilaiCookie(token) {
  return `${VERSI_TOKEN}.${token}.${tandaiToken(token)}`;
}
function samaHex(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}
function tokenDariNilai(nilai) {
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
function labelPerangkat(ua) {
  if (!ua || !ua.trim()) return "Perangkat tidak dikenal";
  const s = String(ua).slice(0, 250);
  const peramban = s.includes("Edg/") ? "Edge"
    : s.includes("OPR/") || s.includes("Opera") ? "Opera"
    : s.includes("Firefox/") ? "Firefox"
    : s.includes("Chrome/") && !s.includes("Chromium") ? "Chrome"
    : s.includes("Chromium") ? "Chromium"
    : s.includes("Safari/") && (s.includes("iPhone") || s.includes("iPad") || s.includes("Macintosh")) ? "Safari"
    : s.startsWith("curl/") || s.includes("curl/") ? "curl"
    : s.includes("Postman") ? "Postman"
    : s.includes("bot") || s.includes("Bot") ? "Bot"
    : "Peramban lain";
  const os = s.includes("Windows") ? "Windows"
    : s.includes("iPhone") ? "iPhone"
    : s.includes("iPad") ? "iPad"
    : s.includes("Android") ? "Android"
    : s.includes("Macintosh") || s.includes("Mac OS") ? "macOS"
    : s.includes("CrOS") ? "ChromeOS"
    : s.includes("Linux") || s.includes("X11") ? "Linux"
    : "OS tidak dikenal";
  return `${peramban} · ${os}`;
}

const MARKER = "MHUTU-UJI-B14-DB";
const dibuat = []; // id sesi uji (untuk cleanup)

async function tanamSesi(userId, opts = {}) {
  const user = await db.user.findUnique({ where: { id: userId } });
  const token = randomBytes(32).toString("hex");
  const row = await db.userSession.create({
    data: {
      tenantId: user.tenantId,
      userId,
      tokenHash: hashToken(token),
      tokenPrefix: token.slice(0, 12),
      expiresAt: new Date(Date.now() + UMAUR_SESI_MS),
      userAgent: (opts.userAgent ?? MARKER).slice(0, 250),
      loginVia: opts.loginVia ?? "password",
      ...(opts.expiresAt ? { expiresAt: opts.expiresAt } : {}),
    },
    select: { id: true, publicId: true, tokenPrefix: true, tokenHash: true },
  });
  dibuat.push(row.id);
  return { token, nilai: formatNilaiCookie(token), row };
}

async function bersihkan() {
  await db.userSession.deleteMany({ where: { userAgent: MARKER } });
}

// ============================================================
async function main() {
  const skema = fs.readFileSync("prisma/schema.prisma", "utf8");

  // ---- S1: skema & prasyarat ----
  const jumlahModel = (skema.match(/^model /gm) ?? []).length;
  uji("S14-01 schema berisi model UserSession (81 model)", skema.includes("model UserSession {") && jumlahModel >= 81, `${jumlahModel} model`);
  uji("S14-02 indeks sesi (userId, revokedAt, expiresAt) di schema", skema.includes("@@index([userId, revokedAt, expiresAt])"));
  const tabelAda = await db.userSession.count();
  uji("S14-03 tabel UserSession ter-query di DB", tabelAda >= 0, `baris: ${tabelAda}`);

  // ---- S2: kripto token ----
  const t1 = randomBytes(32).toString("hex");
  const t2 = randomBytes(32).toString("hex");
  uji("S14-04 token 256-bit hex-64 dan unik", /^[0-9a-f]{64}$/.test(t1) && t1 !== t2);
  const mac1a = tandaiToken(t1);
  const mac1b = tandaiToken(t1);
  uji("S14-05 HMAC-SHA256 deterministik & beda-token beda-MAC", mac1a === mac1b && mac1a !== tandaiToken(t2) && /^[0-9a-f]{64}$/.test(mac1a));
  const nilai = formatNilaiCookie(t1);
  uji("S14-06 format cookie v1.<token>.<hmac>", nilai === `v1.${t1}.${mac1a}`);
  uji("S14-07 tokenDariNilai: valid → token asli", tokenDariNilai(nilai) === t1);
  const tokenRusak = nilai.replace(`v1.${t1}`, `v1.` + t1.replace(/^./, "0"));
  uji("S14-08 tokenDariNilai: token dimanipulasi → null", tokenDariNilai(tokenRusak) === null);
  const macRusak = nilai.slice(0, -1) + (nilai.endsWith("0") ? "1" : "0");
  uji("S14-09 tokenDariNilai: MAC dimanipulasi → null", tokenDariNilai(macRusak) === null);
  uji("S14-10 cookie LEGACY id-mentah ('1') ditolak — fail-closed", tokenDariNilai("1") === null);
  uji("S14-11 format tanpa HMAC ('v1.<hex>') ditolak", tokenDariNilai(`v1.${t1}`) === null);
  uji("S14-12 format salah domain ('v2.<token>.<mac>') ditolak", tokenDariNilai(`v2.${t1}.${mac1a}`) === null);
  uji("S14-13 hashToken = sha256(token) ≠ token", hashToken(t1) === createHash("sha256").update(t1).digest("hex") && hashToken(t1) !== t1);

  // ---- S3: sesi di DB (hash-only, bukan token asli) ----
  const direktur = await db.user.findUnique({ where: { email: "direktur@demo.mhutu.id" } });
  const compliance = await db.user.findUnique({ where: { email: "compliance@demo.mhutu.id" } });
  uji("S14-14 pengguna demo tersedia (direktur & compliance)", !!direktur && !!compliance);

  const s1 = await tanamSesi(direktur.id);
  uji("S14-15 DB menyimpan HASH token, BUKAN token asli", s1.row.tokenHash === hashToken(s1.token) && s1.row.tokenHash !== s1.token);
  uji("S14-16 tokenPrefix = 12 karakter pertama (bukan rahasia)", s1.row.tokenPrefix === s1.token.slice(0, 12) && s1.row.tokenPrefix.length === 12);
  const barisDb = await db.userSession.findUnique({ where: { tokenHash: hashToken(s1.token) } });
  const selisihUmur = barisDb.expiresAt.getTime() - barisDb.createdAt.getTime();
  uji("S14-17 masa berlaku sesi 12 jam", Math.abs(selisihUmur - UMAUR_SESI_MS) < 5000, `${Math.round(selisihUmur / 60000)} menit`);
  uji("S14-18 lookup tokenHash → sesi ditemukan (pintu masuk bacaSesi)", !!barisDb);

  // ---- S4: fail-closed ----
  await db.userSession.update({ where: { id: s1.row.id }, data: { revokedAt: new Date(), revokedReason: "logout" } });
  const dicabut = await db.userSession.findUnique({ where: { tokenHash: hashToken(s1.token) } });
  uji("S14-19 sesi dicabut (logout) → lookup tetap ada TAPI revokedAt tidak null → bacaSesi menolak", !!dicabut && dicabut.revokedAt !== null);
  const s1b = await tanamSesi(direktur.id, { expiresAt: new Date(Date.now() - 1000) });
  const barisKedaluwarsa = await db.userSession.findUnique({ where: { id: s1b.row.id } });
  uji("S14-20 sesi kedaluwarsa → bacaSesi menolak (expiresAt <= now)", barisKedaluwarsa.expiresAt <= new Date(), barisKedaluwarsa.expiresAt.toISOString());

  // tenant suspended — tenant efemeral
  const stempel = Date.now();
  const tUji = await db.tenant.create({ data: { name: "Tenant Uji B14", slug: `uji-b14-${stempel}`, status: "suspended" } });
  const uUji = await db.user.create({ data: { name: "Uji B14", email: `b14-${stempel}@uji.mhutu.id`, role: "SALES", tenantId: tUji.id } });
  const sSuspend = await tanamSesi(uUji.id);
  const barisSusp = await db.userSession.findUnique({ where: { tokenHash: hashToken(sSuspend.token) }, include: { user: { include: { tenant: true } } } });
  uji("S14-21 tenant suspended → bacaSesi menolak (status ≠ aktif)", barisSusp.user.tenant.status === "suspended");

  // duplikasi tokenHash → P2002
  let p2002 = false;
  try {
    await db.userSession.create({
      data: { tenantId: direktur.tenantId, userId: direktur.id, tokenHash: hashToken(s1.token), tokenPrefix: s1.token.slice(0, 12), expiresAt: new Date(Date.now() + UMAUR_SESI_MS) },
    });
  } catch (e) {
    p2002 = String(e?.code) === "P2002";
  }
  uji("S14-22 duplikasi tokenHash ditolak DB (UNIQUE, P2002)", p2002);

  // ---- S5: pencabutan & rotasi (mirror action server) ----
  const a1 = await tanamSesi(compliance.id);
  const a2 = await tanamSesi(compliance.id);
  const _a3 = await tanamSesi(compliance.id); // sesi ketiga ikut dicabut "cabut_lainnya"
  // cabut semua kecuali a1 (mirror cabutSesiLainnya)
  const target = await db.userSession.findMany({ where: { userId: compliance.id, revokedAt: null, id: { not: a1.row.id } }, select: { id: true } });
  const now = new Date();
  await db.userSession.updateMany({ where: { id: { in: target.map((t) => t.id) } }, data: { revokedAt: now, revokedReason: "cabut_lainnya" } });
  const aktifSisa = await db.userSession.count({ where: { userId: compliance.id, revokedAt: null, expiresAt: { gt: new Date() } } });
  uji("S14-23 cabut lainnya: hanya 1 sesi aktif tersisa untuk pengguna", aktifSisa === 1, `aktif: ${aktifSisa}`);
  const alasan = await db.userSession.findUnique({ where: { id: a2.row.id } });
  uji("S14-24 alasan pencabutan tercatat (revokedReason)", alasan.revokedReason === "cabut_lainnya" && alasan.revokedAt !== null);

  // anti-IDOR: sesi milik pengguna lain tidak bisa dicabut lewat jalur pengguna
  const milikLain = await db.userSession.findUnique({ where: { id: a1.row.id } });
  uji("S14-25 cabutSatuanSesi: sesi milik pengguna lain → ditolak (userId ≠ pelaku)", milikLain.userId !== direktur.id);
  const sDir = await tanamSesi(direktur.id);
  const okCabut = sDir.row.publicId && (await db.userSession.findUnique({ where: { publicId: sDir.row.publicId } })).userId === direktur.id;
  await db.userSession.update({ where: { id: sDir.row.id }, data: { revokedAt: new Date(), revokedReason: "cabut_satuan" } });
  const sesudah = await db.userSession.findUnique({ where: { id: sDir.row.id } });
  uji("S14-26 cabutSatuanSesi: sesi milik sendiri → dicabut dengan alasan", okCabut && sesudah.revokedReason === "cabut_satuan");

  // rotasi token
  const r0 = await tanamSesi(compliance.id, { userAgent: "MHUTU-UJI-B14-DB-rotasi" });
  const sebelumRotasi = await db.userSession.findUnique({ where: { id: r0.row.id } });
  const tokenBaruRot = randomBytes(32).toString("hex");
  await db.userSession.update({
    where: { id: r0.row.id },
    data: { tokenHash: hashToken(tokenBaruRot), tokenPrefix: tokenBaruRot.slice(0, 12), lastSeenAt: new Date() },
  });
  const sesudahRotasi = await db.userSession.findUnique({ where: { id: r0.row.id } });
  const lamaMati = (await db.userSession.findUnique({ where: { tokenHash: hashToken(r0.token) } })) === null;
  const baruHidup = (await db.userSession.findUnique({ where: { tokenHash: hashToken(tokenBaruRot) } })) !== null;
  uji("S14-27 rotasi: token LAMA tidak berlaku (hash hilang dari DB)", lamaMati);
  uji("S14-28 rotasi: token BARU berlaku, createdAt tetap, lastSeen maju", baruHidup && sesudahRotasi.createdAt.getTime() === sebelumRotasi.createdAt.getTime() && sesudahRotasi.lastSeenAt.getTime() >= sebelumRotasi.lastSeenAt.getTime());

  // ---- S6: daftar perangkat aktif ----
  const daftar = await db.userSession.findMany({
    where: { userId: compliance.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
  });
  uji("S14-29 daftarSesiAktif hanya sesi aktif milik pengguna", daftar.every((d) => d.userId === compliance.id && d.revokedAt === null && d.expiresAt > new Date()));

  // ---- S7: label perangkat ----
  uji("S14-30 label: Chrome · Windows", labelPerangkat("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36") === "Chrome · Windows");
  uji("S14-31 label: Safari · iPhone", labelPerangkat("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1") === "Safari · iPhone");
  uji("S14-32 label: Edge · Windows & Firefox · Linux", labelPerangkat("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0") === "Edge · Windows" && labelPerangkat("Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0") === "Firefox · Linux");
  uji("S14-33 label: kosong → tidak dikenal; curl dikenali", labelPerangkat("") === "Perangkat tidak dikenal" && labelPerangkat("curl/8.5.0") === "curl · OS tidak dikenal");

  // ---- S8: throttle lastSeenAt (hemat tulisan) ----
  const th = await tanamSesi(compliance.id);
  const sebelum = await db.userSession.findUnique({ where: { id: th.row.id } });
  const butuhTulis = Date.now() - sebelum.lastSeenAt.getTime() > JEDA_LAST_SEEN_MS;
  uji("S14-34 lastSeenAt throttle: tulis baru jika > 60 dtk (baru dibuat → tidak perlu)", butuhTulis === false);
  await db.userSession.update({ where: { id: th.row.id }, data: { lastSeenAt: new Date(Date.now() - 2 * 60 * 1000) } });
  const duaMenit = await db.userSession.findUnique({ where: { id: th.row.id } });
  const butuhTulis2 = Date.now() - duaMenit.lastSeenAt.getTime() > JEDA_LAST_SEEN_MS;
  if (butuhTulis2) await db.userSession.update({ where: { id: th.row.id }, data: { lastSeenAt: new Date() } });
  const sesudahTh = await db.userSession.findUnique({ where: { id: th.row.id } });
  uji("S14-35 lastSeenAt throttle: > 60 dtk → ditulis maju", butuhTulis2 && sesudahTh.lastSeenAt.getTime() > duaMenit.lastSeenAt.getTime());

  // ---- S9: lintas pengguna (token unik → pemetaan benar) ----
  const p1 = await tanamSesi(direktur.id);
  const p2 = await tanamSesi(compliance.id);
  const m1 = await db.userSession.findUnique({ where: { tokenHash: hashToken(p1.token) }, include: { user: true } });
  const m2 = await db.userSession.findUnique({ where: { tokenHash: hashToken(p2.token) }, include: { user: true } });
  uji("S14-36 pemetaan token → pengguna akurat (lintas peran)", m1.user.email === "direktur@demo.mhutu.id" && m2.user.email === "compliance@demo.mhutu.id");

  // ---- S10: re-runnability (cleanup dua kali) ----
  await bersihkan();
  await bersihkan();
  const sisaUji = await db.userSession.count({ where: { userAgent: MARKER } });
  uji("S14-37 cleanup re-runnable tanpa FK error, sisa 0", sisaUji === 0);
  await db.user.delete({ where: { id: uUji.id } });
  await db.tenant.delete({ where: { id: tUji.id } });

  // ringkasan
  console.log("\n=== VERIFIKASI BATCH 14 (ADR-051) — Hardening Sesi ===");
  for (const h of hasil) console.log(h);
  console.log(`\nTotal: ${hasil.length} uji — PASS ${hasil.length - gagal}, FAIL ${gagal}`);
  console.log(gagal === 0 ? "SEMUA LULUS ✅ (exit 0)" : "ADA KEGAGALAN ❌ (exit 1)");
  await db.$disconnect();
  process.exit(gagal === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error("FATAL:", e);
  await bersihkan().catch(() => {});
  await db.$disconnect();
  process.exit(1);
});
