// ============================================================
// Verifikasi Batch 14 — HTTP-level (butuh server produksi berjalan)
// Sesi signed-token ADR-051 e2e: terbit cookie v1.<token>.<HMAC>,
// fail-closed terhadap cookie legacy id-mentah & token dimanipulasi,
// daftar perangkat aktif di /app/keamanan, cabut lainnya / cabut
// satuan / anti-IDOR via server action nyata, logout mencabut di
// server, dan jejak audit SESSION_*.
// Jalankan: npm start, lalu node scripts/verify-batch14-http.mjs
// ============================================================
const BASE = process.env.MHUTU_URL ?? "http://localhost:3000";
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  hasil.push(`[${ok ? "PASS" : "FAIL"}] ${nama}${detail ? ` — ${detail}` : ""}`);
}

async function cek(path, cookie, opts = {}) {
  return fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {}, ...opts });
}

async function ambilActionId(path, cookie, marker) {
  const res = await cek(path, cookie);
  if (res.status !== 200) return null;
  const html = await res.text();
  const forms = html.split("<form").slice(1).map((f) => f.split("</form>")[0]);
  for (const f of forms) {
    if (!f.includes(marker)) continue;
    const m = f.match(/\$ACTION_ID_[0-9a-f]+/);
    if (m) return m[0];
  }
  return null;
}

async function aksi(path, cookie, actionId, fields) {
  const fd = new FormData();
  fd.append(actionId, "");
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fetch(BASE + path, { redirect: "manual", method: "POST", headers: { cookie: cookie ?? "", origin: BASE }, body: fd });
}

function lokasi(res) {
  return `${res.status} ${res.headers.get("location") ?? ""}`;
}
const OK_STATUS = [301, 302, 303, 307, 308];

// ===== mirror murni src/lib/sesi.ts =====
import fs from "fs";
import { createHash, createHmac, randomBytes, scryptSync } from "crypto";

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
function kunciSesi() {
  const rahasia = process.env.SESSION_SECRET || process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, "mhutu-sesi-kunci-v1", 32);
}
function tandaiToken(token) {
  return createHmac("sha256", kunciSesi()).update("mhutu-sesi-v1|" + token).digest("hex");
}

const MARKER = "MHUTU-UJI-B14-HTTP";

async function main() {
  muatEnvLokal();
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();

  const direk = await db.user.findFirst({ where: { role: "DIREKTUR" } });
  const finance = await db.user.findFirst({ where: { role: "FINANCE" } });
  const tenantId = direk.tenantId;
  if (!direk || !finance) { console.error("User demo tidak ditemukan — jalankan seed dulu."); process.exit(1); }

  // cleanup marker dari run sebelumnya (re-runnable)
  const bersihkanMarker = () => db.userSession.deleteMany({ where: { userAgent: { contains: MARKER } } });
  await bersihkanMarker();

  const actMasuk = await ambilActionId("/masuk", null, 'name="email"');
  uji("H14-1 halaman /masuk memuat server action login", !!actMasuk, actMasuk ?? "tidak ada action id");

  async function login(emal, sandi) {
    return aksi("/masuk", null, actMasuk, { email: emal, password: sandi });
  }

  // ===== A. Terbit sesi signed-token =====
  const rBenar = await login("direktur@demo.mhutu.id", "Direktur#2026");
  const setKuki = rBenar.headers.get("set-cookie") ?? "";
  const mKuki = setKuki.match(/mhutu_demo_session=v1\.([0-9a-f]{64})\.([0-9a-f]{64})/);
  uji("H14-2 login benar → cookie sesi berformat v1.<token-256bit>.<HMAC>", OK_STATUS.includes(rBenar.status) && (rBenar.headers.get("location") ?? "").endsWith("/app") && !!mKuki, lokasi(rBenar));
  uji("H14-3 bendera cookie: HttpOnly + SameSite=Lax + Max-Age 43200 (12 jam)", setKuki.toLowerCase().includes("httponly") && /samesite=lax/i.test(setKuki) && setKuki.includes("Max-Age=43200"), setKuki.split(";").map((x) => x.trim()).slice(1).join("; "));

  const kuki = `mhutu_demo_session=v1.${mKuki[1]}.${mKuki[2]}`;
  const auditBuat = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "SESSION_CREATED" }, orderBy: { id: "desc" } });
  uji("H14-4 SESSION_CREATED teraudit (token hash-only, perangkat terekam)", !!auditBuat && !!auditBuat.meta && auditBuat.meta.includes("prefix"), auditBuat?.summary ?? "-");

  // ===== B. Pemakaian sesi + fail-closed =====
  const rApp = await cek("/app", kuki);
  uji("H14-5 GET /app dengan sesi sah → 200", rApp.status === 200, `status ${rApp.status}`);
  const rLegacy = await cek("/app", "mhutu_demo_session=1");
  uji("H14-6 cookie LEGACY id-mentah ditolak server → redirect /masuk", OK_STATUS.includes(rLegacy.status) && (rLegacy.headers.get("location") ?? "").includes("/masuk"), lokasi(rLegacy));
  const tokenRusak = mKuki[1].replace(/^./, mKuki[1][0] === "0" ? "1" : "0");
  const rRusak = await cek("/app", `mhutu_demo_session=v1.${tokenRusak}.${mKuki[2]}`);
  uji("H14-7 token dimanipulasi (MAC tidak cocok) → redirect /masuk", OK_STATUS.includes(rRusak.status) && (rRusak.headers.get("location") ?? "").includes("/masuk"), lokasi(rRusak));
  const tokenAsing = randomBytes(32).toString("hex");
  const rAsing = await cek("/app", `mhutu_demo_session=v1.${tokenAsing}.${tandaiToken(tokenAsing)}`);
  uji("H14-8 HMAC sah tetapi token tak dikenal DB → redirect /masuk", OK_STATUS.includes(rAsing.status) && (rAsing.headers.get("location") ?? "").includes("/masuk"), lokasi(rAsing));

  // ===== C. Daftar perangkat aktif =====
  async function tanamSesiDb(user, ua) {
    const token = randomBytes(32).toString("hex");
    return db.userSession.create({
      data: { tenantId: user.tenantId, userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), tokenPrefix: token.slice(0, 12), expiresAt: new Date(Date.now() + 12 * 3600e3), userAgent: ua, loginVia: "password" },
      select: { id: true, publicId: true, tokenPrefix: true },
    });
  }
  const lain1 = await tanamSesiDb(direk, "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 " + MARKER + "-HP");
  const lain2 = await tanamSesiDb(direk, "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0 " + MARKER + "-Laptop");
  const rKeam = await cek("/app/keamanan", kuki);
  const htmlKeam = await rKeam.text();
  uji("H14-9 /app/keamanan menampilkan seksi Perangkat & Sesi Aktif", rKeam.status === 200 && htmlKeam.includes("Sesi Aktif") && htmlKeam.includes("Perangkat ini") && htmlKeam.includes("Cabut"), `status ${rKeam.status}`);
  uji("H14-10 daftar memuat 3 sesi aktif (2 tokenPrefix tanaman + 1 perangkat ini)", htmlKeam.includes(lain1.tokenPrefix) && htmlKeam.includes(lain2.tokenPrefix), `prefix=${lain1.tokenPrefix.slice(0, 6)}…,${lain2.tokenPrefix.slice(0, 6)}…`);
  uji("H14-11 label perangkat dari UA tampil di daftar", htmlKeam.includes("Chrome · Android") && htmlKeam.includes("Firefox · Linux"));

  // ===== D. Cabut semua perangkat lain (server action nyata) =====
  const actLain = await ambilActionId("/app/keamanan", kuki, "Cabut semua perangkat lain");
  const rLain = actLain ? await aksi("/app/keamanan", kuki, actLain, {}) : null;
  uji("H14-12 aksi cabut lainnya → redirect ok=sesi_lain&n=2", !!rLain && OK_STATUS.includes(rLain.status) && (rLain.headers.get("location") ?? "").includes("ok=sesi_lain") && (rLain.headers.get("location") ?? "").includes("n=2"), rLain ? lokasi(rLain) : "action id tidak ditemukan");
  const [c1, c2, aktifDirek] = await Promise.all([
    db.userSession.findUnique({ where: { id: lain1.id } }),
    db.userSession.findUnique({ where: { id: lain2.id } }),
    db.userSession.count({ where: { userId: direk.id, revokedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  uji("H14-13 kedua sesi tanaman dicabut di server (revokedReason=cabut_lainnya)", c1.revokedReason === "cabut_lainnya" && c2.revokedReason === "cabut_lainnya");
  uji("H14-14 perangkat ini TETAP masuk (sisa 1 sesi aktif direktur)", aktifDirek === 1, `aktif=${aktifDirek}`);
  const auditLain = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "SESSION_REVOKED_OTHERS" }, orderBy: { id: "desc" } });
  uji("H14-15 SESSION_REVOKED_OTHERS teraudit dengan jumlah", !!auditLain && auditLain.summary.includes("2 sesi"), auditLain?.summary ?? "-");

  // ===== E. Cabut satuan + anti-IDOR =====
  const satuan = await tanamSesiDb(direk, MARKER + "-Tablet");
  const actSatuan = await ambilActionId("/app/keamanan", kuki, 'name="sesiPublicId"');
  const rSatuan = actSatuan ? await aksi("/app/keamanan", kuki, actSatuan, { sesiPublicId: satuan.publicId }) : null;
  uji("H14-16 aksi cabut satuan → redirect ok=sesi", !!rSatuan && OK_STATUS.includes(rSatuan.status) && (rSatuan.headers.get("location") ?? "").includes("ok=sesi"), rSatuan ? lokasi(rSatuan) : "action id tidak ditemukan");
  const satuanSetelah = await db.userSession.findUnique({ where: { id: satuan.id } });
  uji("H14-17 sesi satuan dicabut di server (revokedReason=cabut_satuan)", satuanSetelah.revokedReason === "cabut_satuan");

  const sesiFinance = await tanamSesiDb(finance, MARKER + "-Finance");
  const rIdor = actSatuan ? await aksi("/app/keamanan", kuki, actSatuan, { sesiPublicId: sesiFinance.publicId }) : null;
  const financeSetelah = await db.userSession.findUnique({ where: { id: sesiFinance.id } });
  uji("H14-18 anti-IDOR: sesi milik FINANCE tak dapat dicabut DIREKTUR → err=sesi & tetap aktif", !!rIdor && (rIdor.headers.get("location") ?? "").includes("err=sesi") && financeSetelah.revokedAt === null, rIdor ? lokasi(rIdor) : "-");

  // ===== F. Keluar = pencabutan server-side =====
  const actKeluar = await ambilActionId("/app", kuki, "Keluar");
  const rKeluar = actKeluar ? await aksi("/app", kuki, actKeluar, {}) : null;
  uji("H14-19 aksi keluar → redirect /masuk", !!rKeluar && OK_STATUS.includes(rKeluar.status) && (rKeluar.headers.get("location") ?? "").endsWith("/masuk"), rKeluar ? lokasi(rKeluar) : "action id tidak ditemukan");
  const sesiAwal = await db.userSession.findFirst({ where: { userId: direk.id, revokedReason: "logout" }, orderBy: { id: "desc" } });
  uji("H14-20 sesi dicabut di server saat keluar (revokedReason=logout)", !!sesiAwal);
  const rReuse = await cek("/app", kuki);
  uji("H14-21 cookie lama dipakai ulang setelah keluar → ditolak (token mati di DB)", OK_STATUS.includes(rReuse.status) && (rReuse.headers.get("location") ?? "").includes("/masuk"), lokasi(rReuse));

  // ===== G. Masuk lagi → sesi baru + audit =====
  const rMasukLagi = await login("direktur@demo.mhutu.id", "Direktur#2026");
  const setKuki2 = rMasukLagi.headers.get("set-cookie") ?? "";
  const mKuki2 = setKuki2.match(/mhutu_demo_session=v1\.([0-9a-f]{64})\.([0-9a-f]{64})/);
  uji("H14-22 masuk kembali → token sesi BARU berbeda dari sebelumnya", !!mKuki2 && mKuki2[1] !== mKuki[1], `prefix baru=${mKuki2 ? mKuki2[1].slice(0, 12) : "-"}`);
  const jumlahAudit = await db.auditEvent.count({ where: { tenantId, actionCode: "SESSION_CREATED" } });
  uji("H14-23 jejak audit SESSION_CREATED tumbuh sesuai masuk (append-only)", jumlahAudit >= 2, `total=${jumlahAudit}`);

  // ===== Cleanup (re-runnable): baris sesi uji & sesi direktur hasil suite =====
  await bersihkanMarker();
  await db.userSession.deleteMany({ where: { userId: direk.id } });
  await db.userSession.deleteMany({ where: { userId: finance.id, userAgent: { contains: MARKER } } });
  await db.$disconnect();

  console.log("\n=== VERIFIKASI BATCH 14 HTTP (ADR-051) ===");
  for (const h of hasil) console.log(h);
  console.log(`\nBatch 14 HTTP: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) {
    console.error(`GAGAL: ${gagal} uji`);
    process.exit(1);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
