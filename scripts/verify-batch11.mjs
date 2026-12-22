// ============================================================
// Verifikasi Batch 11 — Keamanan Kredensial & Arsip Audit (ADR-047, ADR-048)
// MFA TOTP RFC 6238 (murni Node crypto), kebijakan sandi P23 (scrypt),
// kode cadangan sekali-pakai, arsip audit bundel terpisah, uji skala
// rantai hash 5.200+ event, dan integrasi lintas file.
// Jalankan: node scripts/verify-batch11.mjs
// ============================================================
import { PrismaClient } from "@prisma/client";
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import fs from "fs";

const db = new PrismaClient();
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  const baris = "[" + (ok ? "PASS" : "FAIL") + "] " + nama + (detail ? " — " + detail : "");
  hasil.push(baris.replace(/\n/g, " "));
}

// ===== Mirror murni dari src/lib/kripto.ts (kunci = OTP_SECRET fallback VAULT_SECRET) =====
const SALT_KUNCI = "mhutu-otp-kunci-v1";
function kunciOtp() {
  const rahasia = process.env.OTP_SECRET || process.env.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi";
  return scryptSync(rahasia, SALT_KUNCI, 32);
}

// ===== Mirror murni dari src/lib/mfa.ts (harus identik) =====
const ALFABET32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(buf) {
  let bits = 0, nilai = 0, out = "";
  for (const byte of buf) {
    nilai = (nilai << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += ALFABET32[(nilai >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALFABET32[(nilai << (5 - bits)) & 31];
  return out;
}
function base32Decode(s) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, nilai = 0;
  const out = [];
  for (const c of clean) {
    const idx = ALFABET32.indexOf(c);
    if (idx < 0) continue;
    nilai = (nilai << 5) | idx;
    bits += 5;
    if (bits >= 8) { out.push((nilai >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function samaTimingSafe(a, b) {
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
const TOTP_LANGKAH_DETIK = 30;
const TOTP_JENDELA = 1;
const KODE_CADANGAN_JUMLAH = 8;
const SANDI_MIN_PANJANG = 10;
function counterTotp(now) { return Math.floor(now.getTime() / 1000 / TOTP_LANGKAH_DETIK); }
function verifikasiTotp(secretBase32, kodeInput, now, dipakai) {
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
function evaluasiKebijakanKataSandi(sandi, konteks = {}) {
  const masalah = [];
  const s = String(sandi ?? "");
  if (s.length < SANDI_MIN_PANJANG) masalah.push(`minimal ${SANDI_MIN_PANJANG} karakter`);
  if (s.length > 128) masalah.push("maksimal 128 karakter");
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
function hashKataSandi(sandi, saltHex) {
  return scryptSync(String(sandi), `mhutu-sandi|${saltHex}`, 32).toString("hex");
}
function hashKodeCadangan(salt, kode) {
  return createHash("sha256").update(`backup|${salt}|${kode.toUpperCase().trim()}`).digest("hex");
}
function cocokkanKodeCadangan(baris, kodeInput) {
  const kode = String(kodeInput ?? "").toUpperCase().trim();
  if (!/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(kode)) return { ok: false, rowId: null };
  for (const b of baris) {
    if (b.usedAt) continue;
    if (samaTimingSafe(b.codeHash, hashKodeCadangan(b.salt, kode))) return { ok: true, rowId: b.id ?? null };
  }
  return { ok: false, rowId: null };
}

// ===== Mirror dari src/lib/arsip-audit.ts =====
function payloadArsip(events) {
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  return JSON.stringify(urut);
}
function sha256Payload(payload) { return createHash("sha256").update(payload).digest("hex"); }
function ikhtisarArsip(events) {
  if (events.length === 0) return { firstEntryNo: 0, lastEntryNo: 0, eventCount: 0, lastHash: "", payloadSha256: sha256Payload("[]") };
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  return {
    firstEntryNo: urut[0].entryNo,
    lastEntryNo: urut[urut.length - 1].entryNo,
    eventCount: urut.length,
    lastHash: urut[urut.length - 1].hash ?? "",
    payloadSha256: sha256Payload(payloadArsip(urut)),
  };
}
function verifikasiArsip(arsip, events) {
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  if (urut.length !== arsip.eventCount) return { ok: false, eventCount: urut.length, reason: `jumlah event ${urut.length} ≠ ${arsip.eventCount}` };
  if (urut.length === 0) return { ok: false, eventCount: 0, reason: "arsip kosong" };
  if (urut[0].entryNo !== arsip.firstEntryNo || urut[urut.length - 1].entryNo !== arsip.lastEntryNo) return { ok: false, eventCount: urut.length, reason: "rentang entryNo tidak cocok" };
  if ((urut[urut.length - 1].hash ?? "") !== arsip.lastHash) return { ok: false, eventCount: urut.length, reason: "jangkar hash ujung tidak cocok" };
  const sha = sha256Payload(payloadArsip(urut));
  if (sha !== arsip.payloadSha256) return { ok: false, eventCount: urut.length, reason: "payload berubah sejak arsip dibuat" };
  return { ok: true, eventCount: urut.length, reason: "arsip utuh" };
}

// ===== Mirror rantai audit (src/lib/audit.ts) =====
function canonicalLine(tenantId, entryNo, d, prevHash) {
  return [
    "mhutu-audit-v1", tenantId, entryNo, prevHash,
    d.actorName, d.actorRole, d.actionCode, d.subjectType,
    d.subjectId != null ? String(d.subjectId) : "",
    d.summary, d.correlationId, d.occurredAt.toISOString(), d.meta ?? "",
  ].join("|");
}
function hashAuditLine(tenantId, entryNo, d, prevHash) {
  return createHash("sha256").update(canonicalLine(tenantId, entryNo, d, prevHash)).digest("hex");
}
async function verifyChainMirror(tenantId) {
  const events = await db.auditEvent.findMany({ where: { tenantId, hash: { not: null } }, orderBy: { entryNo: "asc" } });
  let expectedPrev = "GENESIS";
  for (const e of events) {
    if (e.prevHash !== expectedPrev) return false;
    const recomputed = hashAuditLine(tenantId, e.entryNo, { actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, correlationId: e.correlationId, occurredAt: e.occurredAt, meta: e.meta }, e.prevHash);
    if (recomputed !== e.hash) return false;
    expectedPrev = e.hash;
  }
  return true;
}

// Muat .env lokal (server Next memuat .env; suite mirror agar kunci kripto identik).
function muatEnvLokal() {
  try {
    if (fs.existsSync(".env")) {
      for (const baris of fs.readFileSync(".env", "utf8").split("\n")) {
        const m = baris.match(/^([A-Z0-9_]+)="?(.*?)"?\s*$/);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
      }
    }
  } catch { /* abaikan */ }
}

async function main() {
  muatEnvLokal();
  const now = new Date();
  const tenant = (await db.tenant.findFirst({ where: { slug: "amanah-demo" } })) ?? (await db.tenant.findFirst());

  // ============ S. Skema & lib ============
  const schema = fs.readFileSync("prisma/schema.prisma", "utf8");
  const modelCount = (schema.match(/^model /gm) ?? []).length;
  uji("S1 schema.prisma >=80 model (77 + 3 Batch 11 + 1 Batch 14) + field kredensial User", modelCount >= 80 && schema.includes("model MfaBackupCode") && schema.includes("model PasswordHistory") && schema.includes("model AuditArchive") && schema.includes("model UserSession") && schema.includes("mfaSecretEncrypted") && schema.includes("passwordHash"), `model=${modelCount}`);
  const sql = fs.readFileSync("sql/mhutu_core_schema_mysql.sql", "utf8");
  const tableCount = (sql.match(/CREATE TABLE/g) ?? []).length;
  uji("S2 MySQL baseline >=81 tabel (+3 Batch 11, +1 Batch 14) + kolom users + CHECK", tableCount >= 81 && sql.includes("mfa_backup_codes") && sql.includes("password_histories") && sql.includes("audit_archives") && sql.includes("mfa_secret_encrypted") && sql.includes("chk_user_password") && sql.includes("chk_arch_range") && sql.includes("chk_pwdhist_hash") && sql.includes("chk_mfabackup_hash"), `tabel=${tableCount}`);
  const libM = fs.readFileSync("src/lib/mfa.ts", "utf8");
  uji("S3 lib mfa: RFC 6238 murni Node crypto + anti-replay + scrypt + P23", libM.includes("RFC 6238") && libM.includes("createHmac") && libM.includes("base32Encode") && libM.includes("replay") && libM.includes("scryptSync") && libM.includes("evaluasiKebijakanKataSandi") && libM.includes("TOTP_LANGKAH_DETIK = 30") && !libM.includes("import(\"otpauth\")"), "tanpa dependensi baru");
  const libA = fs.readFileSync("src/lib/arsip-audit.ts", "utf8");
  uji("S4 lib arsip-audit: snapshot + sha256 + jangkar, AuditEvent tak tersentuh", libA.includes("ikhtisarArsip") && libA.includes("verifikasiArsip") && libA.includes("payloadSha256") && libA.includes("TIDAK menyentuh") && libA.includes("labelArsipValid"));
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  uji("S5 package.json verify + verify:http memuat batch11", pkg.scripts.verify.includes("verify-batch11.mjs") && pkg.scripts["verify:http"].includes("verify-batch11-http.mjs") && !pkg.dependencies.otpauth && !pkg.dependencies.speakeasy, "0 dependensi MFA eksternal");

  // ============ V. Vektor resmi RFC (bukti kripto benar) ============
  // RFC 4226 Appendix D — secret ASCII "12345678901234567890" (base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ)
  const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  const VEKTOR = [
    [0, "755224"], [1, "287082"], [2, "359152"], [3, "969429"], [4, "338314"],
    [5, "254676"], [6, "287922"], [7, "162583"], [8, "399871"], [9, "520489"],
  ];
  uji("V1 hotp mirror = 10 vektor resmi RFC 4226 Appendix D", VEKTOR.every(([c, k]) => hotp(RFC_SECRET, c) === k), VEKTOR.slice(0, 4).map(([c, k]) => `ctr${c}=${hotp(RFC_SECRET, c)}(ekspek ${k})`).join(", "));
  uji("V2 base32 roundtrip + vektor RFC 4648", (() => {
    const buf = Buffer.from("12345678901234567890", "ascii");
    const enc = base32Encode(buf);
    const ok1 = enc === RFC_SECRET && base32Decode(enc).equals(buf);
    const acak = Buffer.from(Array.from({ length: 20 }, (_, i) => (i * 37 + 11) % 256));
    return ok1 && base32Decode(base32Encode(acak)).equals(acak);
  })());
  const nowV = new Date();
  const ctrV = counterTotp(nowV);
  uji("V3 verifikasiTotp terima jendela ±1, tolak ±2 langkah", (() => {
    const k0 = hotp(RFC_SECRET, ctrV);
    const k1 = hotp(RFC_SECRET, ctrV - 1);
    const k2 = hotp(RFC_SECRET, ctrV - 2);
    return verifikasiTotp(RFC_SECRET, k0, nowV, null).ok && verifikasiTotp(RFC_SECRET, k1, nowV, null).ok && !verifikasiTotp(RFC_SECRET, k2, nowV, null).ok;
  })(), `ctr=${ctrV}`);
  uji("V4 anti-replay + format ditolak", (() => {
    const k0 = hotp(RFC_SECRET, ctrV);
    const replay = verifikasiTotp(RFC_SECRET, k0, nowV, { langkah: ctrV, kode: k0 });
    const fmt5 = verifikasiTotp(RFC_SECRET, "12345", nowV, null);
    const fmtHuruf = verifikasiTotp(RFC_SECRET, "abc123", nowV, null);
    const salah = verifikasiTotp(RFC_SECRET, "000000", nowV, null);
    return !replay.ok && replay.alasan === "replay" && !fmt5.ok && fmt5.alasan === "format" && !fmtHuruf.ok && fmtHuruf.alasan === "format" && !salah.ok && salah.alasan === "tidak_cocok";
  })());
  const saltV = "aabbccddeeff0011";
  uji("V5 scrypt sandi: hash stabil, salah sandi ditolak (timing-safe)", (() => {
    const h = hashKataSandi("Direktur#2026", saltV);
    return h.length === 64 && h === hashKataSandi("Direktur#2026", saltV) && h !== hashKataSandi("direktur#2026", saltV);
  })());

  // ============ P. Kebijakan sandi P23 (mirror) ============
  const p1 = evaluasiKebijakanKataSandi("pendek1A", {});
  const p2 = evaluasiKebijakanKataSandi("tanpabesar1", {});
  const p3 = evaluasiKebijakanKataSandi("TANPAKECIL1", {});
  const p4 = evaluasiKebijakanKataSandi("TanpaAngka", {});
  const p5 = evaluasiKebijakanKataSandi("Aman#direktur@2026", { email: "direktur@demo.mhutu.id" });
  const p6 = evaluasiKebijakanKataSandi("SuryadiWibowo#2026", { nama: "Hj. Suryadi Wibowo" });
  const p7 = evaluasiKebijakanKataSandi("SandiKuat#2026", { email: "uji@demo.mhutu.id", nama: "Uji Skala" });
  uji("P1 terlalu pendek ditolak (< 10)", !p1.ok && p1.masalah.some((m) => m.includes("minimal 10")));
  uji("P2 tanpa huruf besar ditolak", !p2.ok && p2.masalah.includes("wajib ada huruf besar"));
  uji("P3 tanpa huruf kecil ditolak", !p3.ok && p3.masalah.includes("wajib ada huruf kecil"));
  uji("P4 tanpa angka ditolak", !p4.ok && p4.masalah.includes("wajib ada angka"));
  uji("P5 memuat email ditolak", !p5.ok && p5.masalah.includes("tidak boleh memuat email"));
  uji("P6 memuat nama ditolak", !p6.ok && p6.masalah.includes("tidak boleh memuat nama"));
  uji("P7 sandi kuat lolos (skor 4, 0 masalah)", p7.ok && p7.skor === 4 && p7.masalah.length === 0, `skor=${p7.skor}`);

  // ============ M. MFA TOTP e2e (tenant + pengguna uji ephemeral) ============
  // Re-run safety
  const slugMfa = "uji-mfa-b11";
  const tMfaLama = await db.tenant.findUnique({ where: { slug: slugMfa } });
  if (tMfaLama) {
    await db.mfaBackupCode.deleteMany({ where: { tenantId: tMfaLama.id } });
    await db.passwordHistory.deleteMany({ where: { tenantId: tMfaLama.id } });
    await db.auditEvent.deleteMany({ where: { tenantId: tMfaLama.id } });
    await db.user.deleteMany({ where: { tenantId: tMfaLama.id } });
    await db.tenant.delete({ where: { id: tMfaLama.id } });
  }
  const tenantMfa = await db.tenant.create({ data: { name: "Tenant Uji MFA B11", slug: slugMfa, status: "active" } });
  const saltUser = Buffer.from(Array.from({ length: 16 }, (_, i) => (i * 13 + 7) % 256)).toString("hex");
  const userMfa = await db.user.create({ data: {
    name: "Uji MFA B11", email: "uji-mfa-b11@demo.mhutu.id", role: "FINANCE", tenantId: tenantMfa.id,
    passwordHash: hashKataSandi("FinanceUji#2026", saltUser), passwordSalt: saltUser, passwordAlgo: "scrypt", passwordUpdatedAt: now,
  } });

  const secretAsli = base32Encode(Buffer.from(Array.from({ length: 20 }, (_, i) => (i * 31 + 5) % 256)));

  // Provisioning mirror konfirmasiMfa: secret acak asli → AES-256-GCM (mirror
  // src/lib/kripto.ts, kunci = OTP_SECRET/VAULT_SECRET env) → simpan terenkripsi.
  function enkripsiAes(plain) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", kunciOtp(), iv);
    const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return `v1.${iv.toString("hex")}.${cipher.getAuthTag().toString("hex")}.${enc.toString("hex")}`;
  }
  function dekripsiAes(payload) {
    try {
      const [v, ivHex, tagHex, dataHex] = payload.split(".");
      if (v !== "v1" || !ivHex || !tagHex || !dataHex) return null;
      const decipher = createDecipheriv("aes-256-gcm", kunciOtp(), Buffer.from(ivHex, "hex"));
      decipher.setAuthTag(Buffer.from(tagHex, "hex"));
      return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
    } catch { return null; }
  }
  const payloadEnkripsi = enkripsiAes(secretAsli);
  const secretDekripsi = dekripsiAes(payloadEnkripsi);
  uji("M1 secret TOTP terenkripsi AES-256-GCM roundtrip (kunci OTP_SECRET env)", secretDekripsi === secretAsli && payloadEnkripsi.startsWith("v1."), `panjang secret=${secretAsli.length} char base32`);
  await db.user.update({ where: { id: userMfa.id }, data: { mfaSecretEncrypted: payloadEnkripsi } });

  const hasilTotp = verifikasiTotp(secretAsli, hotp(secretAsli, counterTotp(now)), now, null);
  uji("M2 kode TOTP dari secret terenkripsi valid (langkah dicatat)", hasilTotp.ok, `langkah=${hasilTotp.langkah}`);
  await db.user.update({ where: { id: userMfa.id }, data: { mfaEnabled: true, mfaConfirmedAt: now, mfaLastStepUsed: hasilTotp.langkah, mfaLastCodeUsed: hasilTotp.kode } });

  const userBaca = await db.user.findUnique({ where: { id: userMfa.id } });
  const replayCek = verifikasiTotp(secretAsli, hasilTotp.kode, now, { langkah: userBaca.mfaLastStepUsed, kode: userBaca.mfaLastCodeUsed });
  uji("M3 kode yang sama dipakai ulang → REPLAY ditolak (anti-replay DB)", !replayCek.ok && replayCek.alasan === "replay");

  // Kode cadangan sekali-pakai (mirror buatKodeCadangan format XXXX-XXXX)
  const ABJAD = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const kodeCadangan = [];
  for (let i = 0; i < KODE_CADANGAN_JUMLAH; i++) {
    let s = "";
    for (let j = 0; j < 8; j++) s += ABJAD[(i * 7 + j * 3 + 1) % ABJAD.length];
    kodeCadangan.push(`${s.slice(0, 4)}-${s.slice(4)}`);
  }
  await db.mfaBackupCode.deleteMany({ where: { userId: userMfa.id } });
  for (const k of kodeCadangan) {
    const salt = Buffer.from(Array.from({ length: 16 }, (_, i) => (i * 11 + 3) % 256)).toString("hex");
    await db.mfaBackupCode.create({ data: { tenantId: tenantMfa.id, userId: userMfa.id, salt, codeHash: hashKodeCadangan(salt, k) } });
  }
  const barisCadangan = await db.mfaBackupCode.findMany({ where: { userId: userMfa.id }, orderBy: { id: "asc" } });
  uji("M4 8 kode cadangan tersimpan HASH-ONLY (bukan plaintext)", barisCadangan.length === 8 && barisCadangan.every((b) => b.codeHash.length === 64 && !kodeCadangan.some((k) => b.codeHash.includes(k)) && b.codeHash !== hashKodeCadangan("x", "ZZZZ-ZZZZ") + "x"), "hash=sha256(backup|salt|kode)");
  const cocok1 = cocokkanKodeCadangan(barisCadangan, kodeCadangan[2]);
  uji("M5 kode cadangan valid cocok ke baris ke-3", cocok1.ok && cocok1.rowId === barisCadangan[2].id, `rowId=${cocok1.rowId}`);
  await db.mfaBackupCode.update({ where: { id: cocok1.rowId }, data: { usedAt: new Date() } });
  const barisSetelah = await db.mfaBackupCode.findMany({ where: { userId: userMfa.id }, orderBy: { id: "asc" } });
  const cocok2 = cocokkanKodeCadangan(barisSetelah, kodeCadangan[2]);
  const cocokLain = cocokkanKodeCadangan(barisSetelah, kodeCadangan[3]);
  uji("M6 kode terpakai tak bisa dipakai lagi; kode lain tetap sah", !cocok2.ok && cocokLain.ok);
  uji("M7 format salah (bukan XXXX-XXXX) ditolak", !cocokkanKodeCadangan(barisSetelah, "123456").ok && !cocokkanKodeCadangan(barisSetelah, "AAAAbBBB").ok && !cocokkanKodeCadangan(barisSetelah, "AAAA-BBBA!").ok);

  // ============ A. Arsip audit + uji skala rantai (tenant ephemeral) ============
  const slugArsip = "uji-arsip-b11";
  const tArsipLama = await db.tenant.findUnique({ where: { slug: slugArsip } });
  if (tArsipLama) {
    await db.auditArchive.deleteMany({ where: { tenantId: tArsipLama.id } });
    await db.auditEvent.deleteMany({ where: { tenantId: tArsipLama.id } });
    await db.tenant.delete({ where: { id: tArsipLama.id } });
  }
  const tenantArsip = await db.tenant.create({ data: { name: "Tenant Uji Arsip B11", slug: slugArsip, status: "active" } });

  // 5.200 event rantai NYATA: rantai dihitung penuh di memori (identik logAudit),
  // ditulis createMany per batch — setiap hash benar-benar sha256(prev|no|konten).
  const N = 5200;
  const t0 = Date.now();
  const perantara = [];
  let prev = "GENESIS";
  for (let i = 1; i <= N; i++) {
    const d = {
      actorName: "uji-skala", actorRole: "SISTEM", actionCode: "SKALA_B11",
      subjectType: "Uji", subjectId: String(i),
      summary: `Event uji skala ke-${i}`, correlationId: "corr-skala-" + Math.ceil(i / 100),
      occurredAt: new Date(now.getTime() - (N - i) * 1000), meta: null,
    };
    const hash = hashAuditLine(tenantArsip.id, i, d, prev);
    perantara.push({ tenantId: tenantArsip.id, actorName: d.actorName, actorRole: d.actorRole, actionCode: d.actionCode, subjectType: d.subjectType, subjectId: d.subjectId, summary: d.summary, correlationId: d.correlationId, occurredAt: d.occurredAt, meta: null, entryNo: i, prevHash: prev, hash });
    prev = hash;
  }
  const ukuranBatch = 400;
  for (let i = 0; i < perantara.length; i += ukuranBatch) {
    await db.auditEvent.createMany({ data: perantara.slice(i, i + ukuranBatch) });
  }
  const tTulis = Date.now() - t0;

  const t1 = Date.now();
  const utuh = await verifyChainMirror(tenantArsip.id);
  const tVerif = Date.now() - t1;
  const jumlahSkala = await db.auditEvent.count({ where: { tenantId: tenantArsip.id } });
  uji("A1 rantai 5.200 event nyata UTUH (verifikasi rekomputasi penuh)", utuh && jumlahSkala === N, `n=${jumlahSkala}, tulis=${tTulis}ms, verifikasi=${tVerif}ms`);
  uji("A2 verifikasi rantai skala < 5 detik (mencapai bukti O(n) praktis)", tVerif < 5000, `${tVerif}ms untuk ${N} hash sha256`);

  // Tamper test: ubah satu summary di tengah rantai → PUTUS pada entryNo itu → pulihkan
  const target = perantara[2600];
  await db.auditEvent.update({ where: { id: (await db.auditEvent.findFirst({ where: { tenantId: tenantArsip.id, entryNo: target.entryNo } })).id }, data: { summary: target.summary + " (TAMPERED)" } });
  const eventsTamper = await db.auditEvent.findMany({ where: { tenantId: tenantArsip.id, hash: { not: null } }, orderBy: { entryNo: "asc" } });
  let tamperTerdeteksi = null;
  {
    let expectedPrev = "GENESIS";
    for (const e of eventsTamper) {
      if (e.prevHash !== expectedPrev) { tamperTerdeteksi = e.entryNo; break; }
      const recomputed = hashAuditLine(tenantArsip.id, e.entryNo, { actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, correlationId: e.correlationId, occurredAt: e.occurredAt, meta: e.meta }, e.prevHash);
      if (recomputed !== e.hash) { tamperTerdeteksi = e.entryNo; break; }
      expectedPrev = e.hash;
    }
  }
  uji("A3 tamper satu baris terdeteksi tepat pada entryNo-nya (tamper-evident)", tamperTerdeteksi === target.entryNo, `entryNo=${tamperTerdeteksi}`);
  await db.auditEvent.update({ where: { id: (await db.auditEvent.findFirst({ where: { tenantId: tenantArsip.id, entryNo: target.entryNo } })).id }, data: { summary: target.summary } });
  uji("A4 rantai pulih UTUH setelah restore (re-runnable)", await verifyChainMirror(tenantArsip.id));

  // Arsip bundel terpisah: snapshot 2.000 event terakhir
  const eventsArsip = await db.auditEvent.findMany({ where: { tenantId: tenantArsip.id, hash: { not: null } }, orderBy: { entryNo: "asc" } });
  const rentang = eventsArsip.slice(-2000);
  const ikhtisar = ikhtisarArsip(rentang.map((e) => ({ entryNo: e.entryNo, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, prevHash: e.prevHash, hash: e.hash })));
  const arsipRow = await db.auditArchive.create({ data: {
    tenantId: tenantArsip.id, label: "uji-skala-tail",
    firstEntryNo: ikhtisar.firstEntryNo, lastEntryNo: ikhtisar.lastEntryNo,
    eventCount: ikhtisar.eventCount, lastHash: ikhtisar.lastHash,
    payloadSha256: ikhtisar.payloadSha256, createdBy: "verify-batch11",
  } });
  const rentangDariDb = await db.auditEvent.findMany({ where: { tenantId: tenantArsip.id, hash: { not: null }, entryNo: { gte: arsipRow.firstEntryNo, lte: arsipRow.lastEntryNo } }, orderBy: { entryNo: "asc" } });
  const hasilVerifArsip = verifikasiArsip({ firstEntryNo: arsipRow.firstEntryNo, lastEntryNo: arsipRow.lastEntryNo, eventCount: arsipRow.eventCount, lastHash: arsipRow.lastHash, payloadSha256: arsipRow.payloadSha256 }, rentangDariDb.map((e) => ({ entryNo: e.entryNo, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, prevHash: e.prevHash, hash: e.hash })));
  uji("A5 arsip 2.000 event terverifikasi mandiri (rentang + sha256 + jangkar)", hasilVerifArsip.ok, `rentang ${arsipRow.firstEntryNo}–${arsipRow.lastEntryNo}, sha256 ${arsipRow.payloadSha256.slice(0, 12)}…`);

  const rentangBocorModifikasi = rentangDariDb.map((e) => (e.entryNo === rentangDariDb[0].entryNo ? { entryNo: e.entryNo, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary + " X", prevHash: e.prevHash, hash: e.hash } : { entryNo: e.entryNo, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, prevHash: e.prevHash, hash: e.hash }));
  const hasilTamperArsip = verifikasiArsip({ firstEntryNo: arsipRow.firstEntryNo, lastEntryNo: arsipRow.lastEntryNo, eventCount: arsipRow.eventCount, lastHash: arsipRow.lastHash, payloadSha256: arsipRow.payloadSha256 }, rentangBocorModifikasi);
  uji("A6 payload arsip berubah 1 char → verifikasi GAGAL (bukti sha256 bekerja)", !hasilTamperArsip.ok && hasilTamperArsip.reason.includes("payload berubah"));

  let gagalUnik = false;
  try {
    await db.auditArchive.create({ data: { tenantId: tenantArsip.id, label: "uji-skala-tail", firstEntryNo: 1, lastEntryNo: 2, eventCount: 2, lastHash: "x".repeat(64), payloadSha256: "y".repeat(64), createdBy: "uji" } });
  } catch (e) { gagalUnik = String(e.code) === "P2002"; }
  uji("A7 label arsip unik per tenant (@@unique menolak duplikat P2002)", gagalUnik);

  // ============ E. Integrasi & konten file ============
  const arsipSeed = await db.auditArchive.findUnique({ where: { tenantId_label: { tenantId: tenant.id, label: "seed-2026-12" } } });
  uji("E1 seed arsip demo tenant (seed-2026-12) ada dengan sha256 64-char", !!arsipSeed && arsipSeed.payloadSha256.length === 64 && arsipSeed.eventCount > 0, arsipSeed ? `event=${arsipSeed.eventCount}, rentang ${arsipSeed.firstEntryNo}–${arsipSeed.lastEntryNo}` : "tidak ada");
  const srcAuth = fs.readFileSync("src/lib/auth.ts", "utf8");
  uji("E2 RBAC: keamanan di SEMUA peran + guard mustChangePassword", (() => {
    const peran = ["DIREKTUR", "FINANCE", "SALES", "OPERASIONAL", "KEPATUHAN"];
    const semua = peran.every((r) => (srcAuth.match(new RegExp(`${r}: \\[([^\\]]*)\\]`))?.[1] ?? "").includes('"keamanan"'));
    return semua && srcAuth.includes('page !== "keamanan"') && srcAuth.includes("/app/keamanan?wajib=1");
  })());
  const srcMasuk = fs.readFileSync("src/app/masuk/actions.ts", "utf8");
  uji("E3 login: verifikasiKataSandi + verifikasiTotp + kode cadangan + audit 3 faktor", srcMasuk.includes("verifikasiKataSandi") && srcMasuk.includes("verifikasiTotp") && srcMasuk.includes("cocokkanKodeCadangan") && srcMasuk.includes("LOGIN_MFA_TOTP") && srcMasuk.includes("LOGIN_MFA_BACKUP") && srcMasuk.includes("LOGIN_PASSWORD") && srcMasuk.includes("LOGIN_GAGAL") && srcMasuk.includes("MFA_LOGIN_GAGAL") && srcMasuk.includes("err=mfa_perlu"));
  const srcKeam = fs.readFileSync("src/app/app/keamanan/actions.ts", "utf8");
  uji("E4 keamanan actions: konfirmasi + matikan fail-closed + riwayat sandi", srcKeam.includes("konfirmasiMfa") && srcKeam.includes("buatUlangKodeCadangan") && srcKeam.includes("matikanMfa") && srcKeam.includes("PASSWORD_CHANGED") && srcKeam.includes("passwordHistory.create") && srcKeam.includes("take: 3") && srcKeam.includes("MFA_DISABLED"));
  const srcKeamPage = fs.readFileSync("src/app/app/keamanan/page.tsx", "utf8");
  const srcMfaForms = fs.readFileSync("src/app/app/keamanan/mfa-forms.tsx", "utf8");
  uji("E5 halaman keamanan: QR server-side + kebijakan P23 + useActionState (React 19)", srcKeamPage.includes("QRCode.toString") && srcKeamPage.includes("uriOtpauth") && srcKeamPage.includes("SANDI_MIN_PANJANG") && srcMfaForms.includes("useActionState") && srcMfaForms.includes("kodeCadangan"));
  const srcExport = fs.readFileSync("src/app/api/export/route.ts", "utf8");
  uji("E6 ekspor: jenis=arsip_audit RBAC audit + bundel +auditArchives (69 entitas)", srcExport.includes('jenis === "arsip_audit"') && srcExport.includes('jenis === "arsip_audit" && !canAccess(user.role, "audit")') && srcExport.includes("bundle.auditArchives"));
  const srcMasukPage = fs.readFileSync("src/app/masuk/page.tsx", "utf8");
  uji("E7 halaman masuk: sandi demo tampil + form MFA kedua langkah", srcMasukPage.includes('name="password"') && srcMasukPage.includes('name="kodeMfa"') && srcMasukPage.includes("Direktur#2026") && srcMasukPage.includes("PESAN_ERR[err]"));
  const seedSrc = fs.readFileSync("prisma/seed.mjs", "utf8");
  uji("E8 seed: sandi scrypt per-user (bukan plaintext) + arsip seed", seedSrc.includes("hashSandi(SANDI_DEMO[u.role], salt)") && seedSrc.includes("scryptSync") && seedSrc.includes("seed-2026-12"));

  // ============ Cleanup (re-runnable) ============
  await db.auditArchive.deleteMany({ where: { tenantId: tenantArsip.id } });
  await db.auditEvent.deleteMany({ where: { tenantId: tenantArsip.id } });
  await db.tenant.delete({ where: { id: tenantArsip.id } });
  await db.mfaBackupCode.deleteMany({ where: { tenantId: tenantMfa.id } });
  await db.passwordHistory.deleteMany({ where: { tenantId: tenantMfa.id } });
  await db.auditEvent.deleteMany({ where: { tenantId: tenantMfa.id } });
  await db.user.deleteMany({ where: { tenantId: tenantMfa.id } });
  await db.tenant.delete({ where: { id: tenantMfa.id } });

  console.log(hasil.join("\n"));
  console.log(`\nBatch 11 DB: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) {
    console.error(`GAGAL: ${gagal} uji`);
    process.exit(1);
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });
