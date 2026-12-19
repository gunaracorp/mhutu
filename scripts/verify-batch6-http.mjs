// ============================================================
// Verifikasi Batch 6 — HTTP-level (butuh server berjalan)
// Jalankan: npm run start  →  node scripts/verify-batch6-http.mjs
// Menguji: OTP dua-langkah portal (kotak demo/terkunci/kedaluwarsa),
// PWA offline (sw.js + offline.html), endpoint cron outbox (rahasia env).
// ============================================================
import fs from "fs";

const BASE = process.env.MHUTU_URL ?? "http://localhost:3000";
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  hasil.push(`[${ok ? "PASS" : "FAIL"}] ${nama}${detail ? ` — ${detail}` : ""}`);
}

// Baca .env proyek agar rahasia uji sama dengan server (tanpa hardcode di repo).
function bacaEnv() {
  try {
    const isi = fs.readFileSync(".env", "utf8");
    const keluar = {};
    for (const baris of isi.split("\n")) {
      const m = baris.match(/^\s*([A-Z0-9_]+)\s*=\s*"([^"]*)"\s*$/);
      if (m) keluar[m[1]] = m[2];
    }
    return keluar;
  } catch { return {}; }
}
// Gabungkan: isi file .env menang, sisanya dari process.env (CI GitHub Actions
// menyuntikkan rahasia via env workflow, bukan file .env).
const ENV = { ...bacaEnv() };
for (const [k, v] of Object.entries(process.env)) {
  if (!(k in ENV) && v != null) ENV[k] = v;
}
const CRON = ENV.CRON_SECRET ?? "";

// Preflight (Batch 7) — H6-8..10 menuntut CRON_SECRET terisi di .env; tanpa itu
// endpoint cron 503 sesuai desain dan tiga kasus uji pasti gagal. Berhenti dengan
// pesan jelas alih-alih 3 FAIL membingungkan.
if (!CRON) {
  console.error("CRON_SECRET belum diisi (file .env ATAU environment CI) — isi CRON_SECRET (min. 8 karakter), lalu jalankan ulang.");
  process.exit(1);
}

// Mirror kripto (identik src/lib/kripto.ts) untuk menyiapkan baris OTP uji.
const { createHash, createCipheriv, scryptSync, randomBytes } = await import("crypto");
const SALT_KUNCI = "mhutu-otp-kunci-v1";
function kunci() { return scryptSync(ENV.OTP_SECRET || ENV.VAULT_SECRET || "mhutu-demo-secret-ganti-di-produksi", SALT_KUNCI, 32); }
function enkripsiOtp(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", kunci(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${iv.toString("hex")}.${cipher.getAuthTag().toString("hex")}.${enc.toString("hex")}`;
}
function hashKode(salt, kode) { return createHash("sha256").update(`${salt}|${kode}`).digest("hex"); }

async function cek(path, opts = {}) {
  return fetch(BASE + path, { redirect: "manual", ...opts });
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const db = new PrismaClient();
  const tenant = await db.tenant.findFirst();
  const booking = await db.booking.findFirst({ where: { code: "BKG-2026-001" } });
  if (!tenant || !booking) { console.error("Seed tidak lengkap."); process.exit(1); }

  const buatOtp = (over = {}) => db.portalOtp.create({ data: {
    tenantId: tenant.id, purpose: "PORTAL", subjectRef: booking.code,
    maskedPhone: "628129*****27", channel: "demo_screen",
    salt: randomBytes(8).toString("hex"), otpHash: hashKode("s", "123456"),
    otpEncrypted: enkripsiOtp("123456"), expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    issuedByName: "verify-http", ...over,
  } });

  const dibuatOtp = [];
  const snapshotOutbox = await db.outboxEvent.findMany({ where: { status: { in: ["pending", "processing"] } } });

  try {
    // ---- H6-1: /portal langkah 1 render dengan tombol OTP ----
    let r = await cek("/portal");
    let t = await r.text();
    uji("H6-1 /portal langkah-1 render (Kirim Kode OTP)", r.status === 200 && t.includes("Kirim Kode OTP") && t.includes("BKG-2026-001"), `status=${r.status}`);

    // ---- H6-2: kotak demo OTP tampil untuk OTP AKTIF channel demo_screen ----
    const oAktif = await buatOtp();
    dibuatOtp.push(oAktif.id);
    r = await cek(`/portal?otp=${oAktif.id}&ref=${booking.code}&urusan=portal`);
    t = await r.text();
    uji("H6-2 langkah-2: kotak demo OTP tampil + form verifikasi", r.status === 200 && t.includes("123456") && t.includes("Kode demo") && t.includes("Verifikasi"), `otpId=${oAktif.id}`);

    // ---- H6-3: OTP kedaluwarsa → tanpa kotak kode, pesan kedaluwarsa ----
    const oExp = await buatOtp({ expiresAt: new Date(Date.now() - 1000) });
    dibuatOtp.push(oExp.id);
    r = await cek(`/portal?otp=${oExp.id}&ref=${booking.code}&urusan=portal`);
    t = await r.text();
    uji("H6-3 kedaluwarsa: pesan kedaluwarsa, kode tidak ditampilkan", r.status === 200 && !t.includes("123456") && (t.includes("kedaluwarsa") || t.includes("Kedaluwarsa")), `otpId=${oExp.id}`);

    // ---- H6-4: OTP terkunci (3 percobaan) → pesan terkunci ----
    const oLock = await buatOtp({ attempts: 3 });
    dibuatOtp.push(oLock.id);
    r = await cek(`/portal?otp=${oLock.id}&ref=${booking.code}&urusan=portal`);
    t = await r.text();
    uji("H6-4 terkunci: pesan percobaan habis, kode tidak ditampilkan", r.status === 200 && !t.includes("123456") && t.toLowerCase().includes("kunci"), `otpId=${oLock.id}`);

    // ---- H6-5: ref tidak cocok → invalid ----
    r = await cek(`/portal?otp=${oAktif.id}&ref=BKG-TIDAK-ADA&urusan=portal`);
    t = await r.text();
    uji("H6-5 otpId dengan ref asing → tidak menampilkan kode", !t.includes("123456"), "");

    // ---- H6-6: service worker terlayani ----
    r = await cek("/sw.js");
    t = await r.text();
    uji("H6-6 /sw.js 200 (network-first + fallback offline)", r.status === 200 && t.includes("mhutu-sw-v6") && t.includes('/offline.html') && t.includes('addEventListener("fetch"'), `status=${r.status}`);

    // ---- H6-7: offline.html terlayani ----
    r = await cek("/offline.html");
    t = await r.text();
    uji("H6-7 /offline.html 200 (Anda sedang luring)", r.status === 200 && t.includes("luring"), "");

    // ---- H6-8: POST cron tanpa secret → 401 ----
    r = await cek("/api/cron/outbox", { method: "POST" });
    uji("H6-8 POST cron tanpa secret → 401", r.status === 401, `status=${r.status}`);

    // ---- H6-9: POST cron secret salah → 401 ----
    r = await cek("/api/cron/outbox", { method: "POST", headers: { "x-cron-secret": "salah-total" } });
    uji("H6-9 POST cron secret salah → 401", r.status === 401, "");

    // ---- H6-10: POST cron secret benar → 200 + ringkasan dry-run ----
    // FIX BUG re-run: cron menguras maks 50 event per invokasi (FIFO availableAt).
    // Backlog sisa run verifikasi sebelumnya (seed + uji pembayaran/payroll/GR/CRM)
    // bisa ≥50, sehingga baris uji yang baru dibuat tidak kebagian satu invokasi.
    // Solusi: kuras backlog dulu sampai habis, baru buat baris uji → dijamin terkirim.
    for (let i = 0; i < 10; i++) {
      const pre = await cek("/api/cron/outbox", { method: "POST", headers: { "x-cron-secret": CRON, "content-type": "application/json" }, body: JSON.stringify({ tenantId: tenant.id }) });
      const pj = await pre.json().catch(() => ({}));
      if (!pj.ok || !(pj.diproses > 0)) break;
    }
    const ujiRow = await db.outboxEvent.create({ data: {
      tenantId: tenant.id, aggregateType: "VerifyB6", aggregateId: "h6-10", eventType: "NOTIF_EKSEPSI",
      payload: JSON.stringify({ refType: "VerifyB6", refId: "H6-10", summary: "uji drain" }),
    } });
    r = await cek("/api/cron/outbox", { method: "POST", headers: { "x-cron-secret": CRON, "content-type": "application/json" }, body: JSON.stringify({ tenantId: tenant.id }) });
    const j = await r.json().catch(() => ({}));
    const ujiDrained = await db.outboxEvent.findUnique({ where: { id: ujiRow.id } });
    uji("H6-10 POST cron secret benar → 200 dry-run delivered", r.status === 200 && j.ok === true && j.mode === "dry-run" && ujiDrained?.status === "delivered", `diproses=${j.diproses} terkirim=${j.terkirim}`);
    await db.outboxEvent.delete({ where: { id: ujiRow.id } });

    // ---- H6-11: GET cron → 405 ----
    r = await cek("/api/cron/outbox");
    uji("H6-11 GET cron → 405", r.status === 405, `status=${r.status}`);

    // ---- H6-12: /portal/dashboard tanpa sesi → redirect ke /portal ----
    r = await cek("/portal/dashboard");
    uji("H6-12 /portal/dashboard tanpa sesi → redirect", r.status >= 300 && r.status < 400, `status=${r.status}`);

    // ---- H6-13: landing memuat manifest PWA ----
    r = await cek("/");
    t = await r.text();
    uji("H6-13 landing: manifest.webmanifest terpasang", r.status === 200 && t.includes("manifest.webmanifest"), "");
  } finally {
    // Pulihkan state seed: hapus OTP uji; kembalikan outbox pending ke kondisi awal.
    if (dibuatOtp.length) await db.portalOtp.deleteMany({ where: { id: { in: dibuatOtp } } });
    for (const row of snapshotOutbox) {
      await db.outboxEvent.update({
        where: { id: row.id },
        data: { status: row.status, attempts: row.attempts, availableAt: row.availableAt, processedAt: null, lastError: row.lastError },
      });
    }
    await db.$disconnect();
  }

  for (const h of hasil) console.log(h);
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  process.exit(gagal === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
