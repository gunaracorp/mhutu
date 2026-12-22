// ============================================================
// Verifikasi Batch 11 — HTTP-level (butuh server produksi berjalan)
// Login produksi-shaped e2e: kata sandi salah/benar, MFA TOTP (tanpa kode,
// salah, benar, replay), kode cadangan sekali-pakai, aktif/mematikan MFA
// via server action nyata, ganti sandi (P23) + kebijakan ditolak,
// arsip audit via action + ekspor CSV/bundel.
// Jalankan: npm start, lalu node scripts/verify-batch11-http.mjs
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

// Form useActionState (React 19): progressive enhancement memakai $ACTION_REF_N
// + $ACTION_N:x + $ACTION_KEY (bukan $ACTION_ID). Ekstrak semuanya dari form
// yang memuat marker, lalu kirim kembali apa adanya + field pengguna.
async function ambilAksiStateForm(path, cookie, marker) {
  const res = await cek(path, cookie);
  if (res.status !== 200) return null;
  const html = await res.text();
  const forms = html.split("<form").slice(1).map((f) => f.split("</form>")[0]);
  for (const f of forms) {
    if (!f.includes(marker)) continue;
    const tersembunyi = {};
    for (const m of f.matchAll(/<input type="hidden" name="(\$[^"+]+)"(?: value="([^"]*)")?\s*\/?>/g)) {
      tersembunyi[m[1]] = (m[2] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    }
    if (Object.keys(tersembunyi).length > 0) return tersembunyi;
  }
  return null;
}

async function aksiState(path, cookie, tersembunyi, fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(tersembunyi)) fd.append(k, v);
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fetch(BASE + path, { redirect: "manual", method: "POST", headers: { cookie, origin: BASE }, body: fd });
}

async function aksi(path, cookie, actionId, fields) {
  const fd = new FormData();
  fd.append(actionId, "");
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  return fetch(BASE + path, { redirect: "manual", method: "POST", headers: { cookie, origin: BASE }, body: fd });
}

function lokasi(res) {
  return `${res.status} ${res.headers.get("location") ?? ""}`;
}
const OK_STATUS = [301, 302, 303, 307, 308];

// ===== kripto mirror (identik src/lib/kripto.ts + src/lib/mfa.ts) =====
import fs from "fs";
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from "crypto";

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
const SALT_KUNCI = "mhutu-otp-kunci-v1";
function kunciOtp() {
  const rahasia = process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, SALT_KUNCI, 32);
}
function enkripsiAes(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", kunciOtp(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${iv.toString("hex")}.${cipher.getAuthTag().toString("hex")}.${enc.toString("hex")}`;
}
const ALFABET32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(buf) {
  let bits = 0, nilai = 0, out = "";
  for (const byte of buf) {
    nilai = (nilai << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALFABET32[(nilai >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALFABET32[(nilai << (5 - bits)) & 31];
  return out;
}
function base32Decode(s) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, nilai = 0; const out = [];
  for (const c of clean) {
    const idx = ALFABET32.indexOf(c);
    if (idx < 0) continue;
    nilai = (nilai << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((nilai >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function _samaTimingSafe(a, b) {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}
function hotp(secretBase32, counter, digit = 6) {
  const key = base32Decode(secretBase32);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(bin % 10 ** digit).padStart(digit, "0");
}
function counterTotp(now) { return Math.floor(now.getTime() / 1000 / 30); }
function hashKataSandi(sandi, saltHex) {
  return scryptSync(String(sandi), `mhutu-sandi|${saltHex}`, 32).toString("hex");
}
function hashKodeCadangan(salt, kode) {
  return createHash("sha256").update(`backup|${salt}|${kode.toUpperCase().trim()}`).digest("hex");
}


// Batch 14 (ADR-051) — muat .env agar rahasia penandatanganan sesi = rahasia server
function muatEnvSesiLokal() {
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

async function main() {
  muatEnvLokal();
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  // ===== Batch 14 (ADR-051) — cookie sesi kini signed-token =====
  // Cookie id-mentah DITOLAK server (fail-closed). Suite menanam sesi nyata
  // (token hash-only di DB, marker MHUTU-UJI-B14-HTTP) lalu memakai cookie
  // "v1.<token-256bit>.<HMAC-SHA256>" — mirror murni src/lib/sesi.ts.
  muatEnvSesiLokal();
  const kunciSesi = scryptSync(
    process.env.SESSION_SECRET || process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi",
    "mhutu-sesi-kunci-v1",
    32,
  );
  const tandaiToken = (token) => createHmac("sha256", kunciSesi).update("mhutu-sesi-v1|" + token).digest("hex");
  const SESI_UJI = new Map();
  async function mintSesiUji(userId) {
    if (SESI_UJI.has(userId)) return SESI_UJI.get(userId);
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("pengguna demo hilang: " + userId);
    const token = randomBytes(32).toString("hex");
    await db.userSession.create({
      data: {
        tenantId: user.tenantId,
        userId,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        tokenPrefix: token.slice(0, 12),
        expiresAt: new Date(Date.now() + 12 * 3600 * 1000),
        userAgent: "MHUTU-UJI-B14-HTTP",
        loginVia: "password",
      },
    });
    const nilai = `mhutu_demo_session=v1.${token}.${tandaiToken(token)}`;
    SESI_UJI.set(userId, nilai);
    return nilai;
  }
  const bersihkanSesiUji = () => db.userSession.deleteMany({ where: { userAgent: "MHUTU-UJI-B14-HTTP" } });
  await bersihkanSesiUji();

  const users = await db.user.findMany({ orderBy: { id: "asc" } });
  const byRole = (r) => users.find((u) => u.role === r);
  const direktur = byRole("DIREKTUR");
  const finance = byRole("FINANCE");
  const sales = byRole("SALES");
  const _ops = byRole("OPERASIONAL");
  const kepatuhan = byRole("KEPATUHAN");
  const tenantId = finance.tenantId;
  const cookieOf = (userId) => mintSesiUji(userId);

  // ===== Re-run safety (snapshot/restore) =====
  // 1) Pengguna uji A/B + kredensial MFA demo dipulihkan/dihapus.
  // Email unik per run (suffix waktu) agar rate-limit in-memory server tidak
  // menumpuk antar-run — suite re-runnable pada server yang sama berulang kali.
  const runTag = String(Date.now()).slice(-8);
  const EMAL_A = `uji-sandi-b11-${runTag}@demo.mhutu.id`;
  const EMAL_B = `uji-mfa-http-b11-${runTag}@demo.mhutu.id`;
  const sisaUji = await db.user.findMany({ where: { email: { contains: "b11-" } }, select: { id: true, email: true } });
  for (const u of sisaUji) {
    await db.userSession.deleteMany({ where: { userId: u.id } }); // Batch 14 (ADR-051) — sesi kini ber-FK ke User
    await db.mfaBackupCode.deleteMany({ where: { userId: u.id } });
    await db.passwordHistory.deleteMany({ where: { userId: u.id } });
    await db.user.delete({ where: { id: u.id } });
  }
  await db.auditArchive.deleteMany({ where: { tenantId, label: "uji-http-b11" } });
  const sandiAsli = { salt: direktur.passwordSalt, hash: direktur.passwordHash, algo: direktur.passwordAlgo, updated: direktur.passwordUpdatedAt };
  for (const u of [direktur, finance]) {
    if (u.mfaEnabled || u.mfaSecretEncrypted) {
      await db.mfaBackupCode.deleteMany({ where: { userId: u.id } });
      await db.user.update({ where: { id: u.id }, data: { mfaEnabled: false, mfaSecretEncrypted: null, mfaConfirmedAt: null, mfaLastStepUsed: null, mfaLastCodeUsed: null } });
    }
  }

  // Pengguna uji: A (alur sandi), B (alur MFA) — memisahkan rate-limit per email.
  const saltA = randomBytes(16).toString("hex");
  const userA = await db.user.create({ data: {
    name: "Uji Kredensial B11", email: EMAL_A, role: "FINANCE", tenantId,
    passwordHash: hashKataSandi("SandiUji#2026", saltA), passwordSalt: saltA, passwordAlgo: "scrypt", passwordUpdatedAt: new Date(),
  } });
  const saltB = randomBytes(16).toString("hex");
  const userB = await db.user.create({ data: {
    name: "Uji MFA HTTP B11", email: EMAL_B, role: "FINANCE", tenantId,
    passwordHash: hashKataSandi("MfaUji#2026", saltB), passwordSalt: saltB, passwordAlgo: "scrypt", passwordUpdatedAt: new Date(),
  } });

  const actMasuk = await ambilActionId("/masuk", null, 'name="email"');
  uji("H11-1 halaman /masuk memuat form server action (email+password)", !!actMasuk && (await (await cek("/masuk")).text()).includes('name="password"'), actMasuk ?? "tidak ada action id");

  async function login(emal, sandi, kodeMfa = "") {
    const fields = { email: emal, password: sandi };
    if (kodeMfa) fields.kodeMfa = kodeMfa;
    return aksi("/masuk", null, actMasuk, fields);
  }

  // ===== P. Login kata sandi (pengguna A) =====
  const rSalah = await login(EMAL_A, "SandiSalah#999");
  uji("H11-2 login sandi salah → err=kredensial (pesan generik, tanpa bocor)", OK_STATUS.includes(rSalah.status) && (rSalah.headers.get("location") ?? "").includes("err=kredensial"), lokasi(rSalah));
  const auditGagal = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "LOGIN_GAGAL" }, orderBy: { id: "desc" } });
  uji("H11-3 LOGIN_GAGAL teraudit (append-only)", !!auditGagal && auditGagal.summary.includes("kata sandi salah"), auditGagal?.summary ?? "-");

  const rBenar = await login(EMAL_A, "SandiUji#2026");
  const setKuki = rBenar.headers.get("set-cookie") ?? "";
  uji("H11-4 login sandi benar → redirect /app + sesi httpOnly terbit", OK_STATUS.includes(rBenar.status) && (rBenar.headers.get("location") ?? "").endsWith("/app") && setKuki.includes("mhutu_demo_session") && setKuki.toLowerCase().includes("httponly"), lokasi(rBenar));
  const auditMasuk = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "LOGIN_PASSWORD" }, orderBy: { id: "desc" } });
  uji("H11-5 LOGIN_PASSWORD teraudit", !!auditMasuk && auditMasuk.actorName === userA.name, auditMasuk?.summary ?? "-");

  const rKeam = await cek("/app/keamanan", await cookieOf(userA.id));
  const htmlKeam = await rKeam.text();
  uji("H11-6 /app/keamanan peran FINANCE 200 + kebijakan P23 tampil", rKeam.status === 200 && htmlKeam.includes("Ganti Kata Sandi") && htmlKeam.includes("MFA TOTP"), `status=${rKeam.status}`);

  // ===== P2. Ganti sandi e2e (server action) =====
  const actGanti = await ambilActionId("/app/keamanan", await cookieOf(userA.id), 'name="sandiLama"');
  const rLemah = actGanti ? await aksi("/app/keamanan", await cookieOf(userA.id), actGanti, { sandiLama: "SandiUji#2026", sandiBaru: "lemah", konfirmasi: "lemah" }) : null;
  uji("H11-7 sandi lemah ditolak kebijakan P23 → err=kebijakan+rincian", !!rLemah && OK_STATUS.includes(rLemah.status) && (rLemah.headers.get("location") ?? "").includes("err=kebijakan") && (rLemah.headers.get("location") ?? "").includes("rincian="), rLemah ? lokasi(rLemah) : "action id tidak ditemukan");

  const rLama = await aksi("/app/keamanan", await cookieOf(userA.id), actGanti, { sandiLama: "Salah#2026x", sandiBaru: "SandiUjiBaru#2026", konfirmasi: "SandiUjiBaru#2026" });
  uji("H11-8 sandi lama salah → err=sandi_lama", OK_STATUS.includes(rLama.status) && (rLama.headers.get("location") ?? "").includes("err=sandi_lama"), lokasi(rLama));

  const rGanti = await aksi("/app/keamanan", await cookieOf(userA.id), actGanti, { sandiLama: "SandiUji#2026", sandiBaru: "SandiUjiBaru#2026", konfirmasi: "SandiUjiBaru#2026" });
  uji("H11-9 ganti sandi sah → ok=sandi", OK_STATUS.includes(rGanti.status) && (rGanti.headers.get("location") ?? "").includes("ok=sandi"), lokasi(rGanti));
  // Batch 14 (ADR-051) — ganti sandi kini DIROTASI tokennya: cookie baru diterbitkan
  // pada respons action. Suite menangkap rotasi nyata ini (e2e) dan memakai token baru.
  const setKukiRotasi = rGanti.headers.get("set-cookie") ?? "";
  const mRotasi = setKukiRotasi.match(/mhutu_demo_session=(v1\.[0-9a-f]{64}\.[0-9a-f]{64})/);
  uji("H11-9b rotasi token saat ganti sandi (ADR-051) — cookie baru diterbitkan", !!mRotasi, mRotasi ? "prefix=" + mRotasi[1].slice(8, 20) : "tidak ada set-cookie");
  if (mRotasi) SESI_UJI.set(userA.id, `mhutu_demo_session=${mRotasi[1]}`);
  const userA2 = await db.user.findUnique({ where: { id: userA.id } });
  const riwayat = await db.passwordHistory.findMany({ where: { userId: userA.id }, orderBy: { changedAt: "desc" } });
  uji("H11-10 hash DB berganti + riwayat append-only 1 baris (hash lama)", userA2.passwordHash !== hashKataSandi("SandiUji#2026", saltA) && userA2.passwordHash === hashKataSandi("SandiUjiBaru#2026", userA2.passwordSalt) && riwayat.length === 1 && riwayat[0].passwordHash === hashKataSandi("SandiUji#2026", saltA), `riwayat=${riwayat.length}`);
  const auditPwd = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "PASSWORD_CHANGED" }, orderBy: { id: "desc" } });
  uji("H11-11 PASSWORD_CHANGED teraudit", !!auditPwd, auditPwd?.summary ?? "-");

  const rLoginBaru = await login(EMAL_A, "SandiUjiBaru#2026");
  uji("H11-12 login dengan sandi baru berhasil", OK_STATUS.includes(rLoginBaru.status) && (rLoginBaru.headers.get("location") ?? "").endsWith("/app"), lokasi(rLoginBaru));

  const rPakaiUlang = await aksi("/app/keamanan", await cookieOf(userA.id), actGanti, { sandiLama: "SandiUjiBaru#2026", sandiBaru: "SandiUji#2026", konfirmasi: "SandiUji#2026" });
  uji("H11-13 pakai-ulang sandi lama ditolak → err=pakai_ulang", OK_STATUS.includes(rPakaiUlang.status) && (rPakaiUlang.headers.get("location") ?? "").includes("err=pakai_ulang"), lokasi(rPakaiUlang));

  // ===== M. Login MFA TOTP (pengguna B) =====
  // Aktifkan MFA untuk B via jalur provisioning nyata: secret dienkripsi dengan
  // kunci env yang SAMA dengan server (muatEnvLokal) → dekripsi server pasti cocok.
  const secretB = base32Encode(randomBytes(20));
  await db.user.update({ where: { id: userB.id }, data: { mfaSecretEncrypted: enkripsiAes(secretB), mfaEnabled: true, mfaConfirmedAt: new Date() } });

  const rTanpaKode = await login(EMAL_B, "MfaUji#2026");
  uji("H11-14 MFA aktif + tanpa kode → err=mfa_perlu (TANPA sesi)", OK_STATUS.includes(rTanpaKode.status) && (rTanpaKode.headers.get("location") ?? "").includes("err=mfa_perlu") && !(rTanpaKode.headers.get("set-cookie") ?? "").includes("mhutu_demo_session="), lokasi(rTanpaKode));

  const rKodeSalah = await login(EMAL_B, "MfaUji#2026", "000000");
  uji("H11-15 kode TOTP salah → err=mfa", OK_STATUS.includes(rKodeSalah.status) && (rKodeSalah.headers.get("location") ?? "").includes("err=mfa"), lokasi(rKodeSalah));
  const auditMfaGagal = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "MFA_LOGIN_GAGAL" }, orderBy: { id: "desc" } });
  uji("H11-16 MFA_LOGIN_GAGAL teraudit", !!auditMfaGagal, auditMfaGagal?.summary ?? "-");

  const now1 = new Date();
  const kodeValid = hotp(secretB, counterTotp(now1));
  const rMfaOk = await login(EMAL_B, "MfaUji#2026", kodeValid);
  uji("H11-17 kode TOTP valid → redirect /app + sesi", OK_STATUS.includes(rMfaOk.status) && (rMfaOk.headers.get("location") ?? "").endsWith("/app") && (rMfaOk.headers.get("set-cookie") ?? "").includes("mhutu_demo_session="), lokasi(rMfaOk));
  const b2 = await db.user.findUnique({ where: { id: userB.id } });
  uji("H11-18 langkah TOTP terakhir tercatat (proteksi replay aktif)", b2.mfaLastStepUsed != null && b2.mfaLastCodeUsed === kodeValid, `langkah=${b2.mfaLastStepUsed}`);
  const auditTotp = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "LOGIN_MFA_TOTP" }, orderBy: { id: "desc" } });
  uji("H11-19 LOGIN_MFA_TOTP teraudit (faktor tercatat eksplisit)", !!auditTotp, auditTotp?.summary ?? "-");

  const rReplay = await login(EMAL_B, "MfaUji#2026", kodeValid);
  uji("H11-20 kode yang SAMA dipakai ulang → err=mfa (anti-replay)", OK_STATUS.includes(rReplay.status) && (rReplay.headers.get("location") ?? "").includes("err=mfa"), lokasi(rReplay));

  // Kode cadangan sekali-pakai (2 kode; salah satu langsung terpakai)
  const kodeCad = ["ABCD-EFGH", "JKMN-PQRS"];
  await db.mfaBackupCode.deleteMany({ where: { userId: userB.id } });
  for (const k of kodeCad) {
    const salt = randomBytes(16).toString("hex");
    await db.mfaBackupCode.create({ data: { tenantId, userId: userB.id, salt, codeHash: hashKodeCadangan(salt, k) } });
  }
  const rCad = await login(EMAL_B, "MfaUji#2026", "ABCD-EFGH");
  uji("H11-21 kode cadangan format XXXX-XXXX diterima → sesi", OK_STATUS.includes(rCad.status) && (rCad.headers.get("location") ?? "").endsWith("/app"), lokasi(rCad));
  const barisCad = await db.mfaBackupCode.findMany({ where: { userId: userB.id } });
  const terpakai = barisCad.find((b) => b.codeHash === hashKodeCadangan(b.salt, "ABCD-EFGH"));
  uji("H11-22 kode cadangan ditandai usedAt (sekali-pakai)", !!terpakai?.usedAt && barisCad.find((b) => b.codeHash === hashKodeCadangan(b.salt, "JKMN-PQRS"))?.usedAt == null);
  const auditBackup = await db.auditEvent.findFirst({ where: { tenantId, actionCode: "LOGIN_MFA_BACKUP" }, orderBy: { id: "desc" } });
  uji("H11-23 LOGIN_MFA_BACKUP teraudit", !!auditBackup, auditBackup?.summary ?? "-");
  const rCadUlang = await login(EMAL_B, "MfaUji#2026", "ABCD-EFGH");
  uji("H11-24 kode cadangan terpakai dipakai lagi → err=mfa", OK_STATUS.includes(rCadUlang.status) && (rCadUlang.headers.get("location") ?? "").includes("err=mfa"), lokasi(rCadUlang));

  // ===== M2. Aktifkan MFA untuk DIREKTUR via server action nyata (provisioning e2e) =====
  const actMulai = await ambilActionId("/app/keamanan", await cookieOf(direktur.id), "Mulai aktifkan MFA");
  const rMulai = actMulai ? await aksi("/app/keamanan", await cookieOf(direktur.id), actMulai, {}) : null;
  uji("H11-25 mulaiMfa → redirect ?mfa=siap", !!rMulai && OK_STATUS.includes(rMulai.status) && (rMulai.headers.get("location") ?? "").includes("mfa=siap"), rMulai ? lokasi(rMulai) : "action id tidak ditemukan");
  const d2 = await db.user.findUnique({ where: { id: direktur.id } });
  uji("H11-26 secret DIREKTUR tersimpan TERENKRIPSI, belum aktif", !!d2.mfaSecretEncrypted && d2.mfaSecretEncrypted.startsWith("v1.") && !d2.mfaEnabled);
  const htmlQr = await (await cek("/app/keamanan", await cookieOf(direktur.id))).text();
  uji("H11-27 QR provisioning SVG + blok secret tampil", htmlQr.includes("<svg") && htmlQr.includes("Pindai dengan autentikator"));
  const d3 = await db.user.findUnique({ where: { id: direktur.id } });
  const { dekripsiOtp } = await mirrorDekripsi();
  const secretD = dekripsiOtp(d3.mfaSecretEncrypted);
  uji("H11-28 secret terenkripsi dapat didekripsi server-side (kunci env sama)", !!secretD && /^[A-Z2-7]+$/.test(secretD), `${secretD?.length ?? 0} char base32`);
  const konfTersembunyi = await ambilAksiStateForm("/app/keamanan", await cookieOf(direktur.id), 'id="kode-konfirmasi"');
  const rKonfirm = konfTersembunyi ? await aksiState("/app/keamanan", await cookieOf(direktur.id), konfTersembunyi, { kode: hotp(secretD, counterTotp(new Date())) }) : null;
  const d4 = await db.user.findUnique({ where: { id: direktur.id } });
  uji("H11-29 konfirmasiMfa → mfaEnabled + 8 kode cadangan dibuat", !!rKonfirm && rKonfirm.status < 400 && d4.mfaEnabled && (await db.mfaBackupCode.count({ where: { userId: direktur.id } })) === 8, `status=${rKonfirm?.status ?? "-"}`);
  const actMatikan = await ambilActionId("/app/keamanan", await cookieOf(direktur.id), "Matikan MFA");
  const rMatikan = actMatikan ? await aksi("/app/keamanan", await cookieOf(direktur.id), actMatikan, { kode: hotp(secretD, counterTotp(new Date()) + 1) }) : null;
  const d5 = await db.user.findUnique({ where: { id: direktur.id } });
  uji("H11-30 matikanMfa → mfaEnabled=false, secret & kode cadangan dihapus", !!rMatikan && OK_STATUS.includes(rMatikan.status) && !d5.mfaEnabled && d5.mfaSecretEncrypted == null && (await db.mfaBackupCode.count({ where: { userId: direktur.id } })) === 0, rMatikan ? lokasi(rMatikan) : "-");
  const auditMfaEvents = await db.auditEvent.findMany({ where: { tenantId, actionCode: { in: ["MFA_SETUP_STARTED", "MFA_ENABLED", "MFA_DISABLED"] } }, orderBy: { id: "desc" }, take: 3 });
  uji("H11-31 rantai audit MFA lengkap (SETUP→ENABLED→DISABLED)", auditMfaEvents.length === 3, auditMfaEvents.map((a) => a.actionCode).join(" → "));

  // ===== A. Arsip audit via server action + ekspor =====
  const actArsip = await ambilActionId("/app/audit", await cookieOf(kepatuhan.id), 'name="label"');
  const rArsip = actArsip ? await aksi("/app/audit", await cookieOf(kepatuhan.id), actArsip, { label: "uji-http-b11" }) : null;
  uji("H11-32 buatArsipAudit (KEPATUHAN) → ok=arsip", !!rArsip && OK_STATUS.includes(rArsip.status) && (rArsip.headers.get("location") ?? "").includes("ok=arsip"), rArsip ? lokasi(rArsip) : "action id tidak ditemukan");
  const arsip = await db.auditArchive.findUnique({ where: { tenantId_label: { tenantId, label: "uji-http-b11" } } });
  uji("H11-33 arsip tersimpan: rentang + sha256 64-char", !!arsip && arsip.payloadSha256.length === 64 && arsip.firstEntryNo >= 1 && arsip.lastEntryNo >= arsip.firstEntryNo, arsip ? `${arsip.firstEntryNo}–${arsip.lastEntryNo} (${arsip.eventCount})` : "-");
  const rArsipUlang = await aksi("/app/audit", await cookieOf(kepatuhan.id), actArsip, { label: "uji-http-b11" });
  uji("H11-34 label duplikat ditolak → err=label_arsip_ada", OK_STATUS.includes(rArsipUlang.status) && (rArsipUlang.headers.get("location") ?? "").includes("err=label_arsip_ada"), lokasi(rArsipUlang));
  const rArsipSales = await aksi("/app/audit", await cookieOf(sales.id), actArsip, { label: "uji-sales" });
  uji("H11-35 SALES ditolak buat arsip (deny-by-default)", OK_STATUS.includes(rArsipSales.status) && ((rArsipSales.headers.get("location") ?? "").includes("ditolak=") || (rArsipSales.headers.get("location") ?? "").includes("peran_arsip")), lokasi(rArsipSales));

  const rCsvFin = await cek("/api/export?jenis=arsip_audit", await cookieOf(finance.id));
  const csvFin = await rCsvFin.text();
  uji("H11-36 ekspor CSV arsip_audit FINANCE 200 (header + baris uji)", rCsvFin.status === 200 && csvFin.includes("sha256 payload") && csvFin.includes("uji-http-b11"), `status=${rCsvFin.status}`);
  const rCsvSales = await cek("/api/export?jenis=arsip_audit", await cookieOf(sales.id));
  uji("H11-37 ekspor arsip_audit SALES 403 (RBAC audit)", rCsvSales.status === 403, `status=${rCsvSales.status}`);
  const rBundel = await cek("/api/export?jenis=bundel", await cookieOf(direktur.id));
  const bundel = JSON.parse(await rBundel.text());
  uji("H11-38 bundel mhutu-export-v1 memuat auditArchives (entitas ke-69)", rBundel.status === 200 && Array.isArray(bundel.data.auditArchives) && bundel.data.auditArchives.length >= 1, `arsip=${bundel.data.auditArchives?.length ?? 0}`);

  // ===== Cleanup: pulihkan seluruh keadaan awal (re-runnable) =====
  // PENTING: baris AUDIT TIDAK PERNAH dihapus (append-only, ADR-045) — menghapus
  // baris di tengah rantai merusak keutuhan hash chain tenant. Jejak uji (login,
  // MFA, PASSWORD_CHANGED, AUDIT_ARCHIVED) dibiarkan sebagai riwayat sah; rantai
  // tetap tersambung. Yang dipulihkan hanya STATE: arsip uji, pengguna uji,
  // kode cadangan/riwayat sandi pengguna uji, dan status MFA demo.
  await db.auditArchive.deleteMany({ where: { tenantId, label: "uji-http-b11" } });
  await db.mfaBackupCode.deleteMany({ where: { userId: { in: [userA.id, userB.id] } } });
  await db.passwordHistory.deleteMany({ where: { userId: { in: [userA.id, userB.id] } } });
  await db.userSession.deleteMany({ where: { userId: { in: [userA.id, userB.id] } } }); // Batch 14 (ADR-051)
  await db.user.delete({ where: { id: userA.id } });
  await db.user.delete({ where: { id: userB.id } });
  // Pulihkan sandi asli DIREKTUR (suite hanya mengubah pengguna uji; jaga tetap identik)
  await db.user.update({ where: { id: direktur.id }, data: { passwordHash: sandiAsli.hash, passwordSalt: sandiAsli.salt, passwordAlgo: sandiAsli.algo, passwordUpdatedAt: sandiAsli.updated, mfaEnabled: false, mfaSecretEncrypted: null, mfaConfirmedAt: null, mfaLastStepUsed: null, mfaLastCodeUsed: null } });
  await db.mfaBackupCode.deleteMany({ where: { userId: direktur.id } });
  // Pemulihan keadaan MFA finance (tak diubah — jaga identik)
  await db.user.update({ where: { id: finance.id }, data: { mfaEnabled: finance.mfaEnabled, mfaSecretEncrypted: finance.mfaSecretEncrypted } });

  await bersihkanSesiUji();

  console.log(hasil.join("\n"));
  console.log(`\nBatch 11 HTTP: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) {
    console.error(`GAGAL: ${gagal} uji`);
    process.exit(1);
  }
  await db.$disconnect();
}

// Dekripsi mirror (identik src/lib/kripto.ts) — dipanggil butir malas
let _mirror = null;
async function mirrorDekripsi() {
  if (!_mirror) {
    _mirror = {
      dekripsiOtp(payload) {
        try {
          const [v, ivHex, tagHex, dataHex] = payload.split(".");
          if (v !== "v1" || !ivHex || !tagHex || !dataHex) return null;
          const decipher = createDecipheriv("aes-256-gcm", kunciOtp(), Buffer.from(ivHex, "hex"));
          decipher.setAuthTag(Buffer.from(tagHex, "hex"));
          return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
        } catch { return null; }
      },
    };
  }
  return _mirror;
}

main().catch((e) => { console.error(e); process.exit(1); });
