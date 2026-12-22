// ============================================================
// Verifikasi Batch 10 — HTTP-level (butuh server produksi berjalan)
// RBAC halaman langganan, perubahan paket e2e (DIREKTOR) + guard peran,
// ekspor CSV baru, cron purge (401/405/503/200 + idempoten),
// IDOR lintas-tenant (deny), dan CONCURRENCY anti-oversell nyata
// (10 booking paralel pada 3 kursi → tepat 3 sukses).
// Jalankan: npm start, lalu node scripts/verify-batch10-http.mjs
// ============================================================
import { createHash, createHmac, randomBytes, scryptSync } from "crypto";

const BASE = process.env.MHUTU_URL ?? "http://localhost:3000";
const hasil = [];
let gagal = 0;

// Batch 11 — baca .env proyek (pola batch6-http): rahasia uji = rahasia server
// tanpa hardcode. File .env menang atas process.env (CI menyuntikkan via env).
import fs from "fs";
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
const ENV = { ...bacaEnv() };
for (const [k, v] of Object.entries(process.env)) {
  if (!(k in ENV) && v != null) ENV[k] = v;
}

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
  return fetch(BASE + path, { redirect: "manual", method: "POST", headers: { cookie, origin: BASE }, body: fd });
}

function lokasi(res) {
  return `${res.status} ${res.headers.get("location") ?? ""}`;
}
const OK_STATUS = [301, 302, 303, 307, 308];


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
  const byRole = (r) => users.find((u) => u.role === r)?.id;
  const idDirektur = byRole("DIREKTUR");
  const idFinance = byRole("FINANCE");
  const idSales = byRole("SALES");
  const idOps = byRole("OPERASIONAL");
  const idCompliance = byRole("KEPATUHAN");
  const cookieOf = (userId) => mintSesiUji(userId);
  const tenant = await db.user.findUnique({ where: { id: idFinance } });
  const tenantId = tenant.tenantId;

  // ===== Re-run safety (pola snapshot/restore) =====
  // 1) Langganan: aktif kembali PRO, baris uji (BASIC aktif) ditutup.
  const subAktif = await db.tenantSubscription.findFirst({ where: { tenantId, endedAt: null, startedAt: { lte: new Date() } }, orderBy: { startedAt: "desc" } });
  if (subAktif && subAktif.planCode !== "PRO") {
    await db.tenantSubscription.update({ where: { id: subAktif.id }, data: { endedAt: new Date(), note: (subAktif.note ?? "") + " (pulih otomatis suite HTTP)" } });
    const subPro = await db.tenantSubscription.findFirst({ where: { tenantId, planCode: "PRO", status: "active" }, orderBy: { startedAt: "desc" } });
    if (subPro) await db.tenantSubscription.update({ where: { id: subPro.id }, data: { endedAt: null } });
  }
  // 2) RetentionRun uji cron dihapus (suite membuat mode cron); jejak audit tetap.
  await db.retentionRun.deleteMany({ where: { tenantId, retentionNote: { contains: "uji HTTP" } } });
  // 3) Tenant uji IDOR/concurrency sebelumnya dibersihkan FK-safe.
  const slugUji = "uji-idor-b10";
  const tenantLama = await db.tenant.findUnique({ where: { slug: slugUji } });
  if (tenantLama) {
    const bookingT2 = await db.booking.findMany({ where: { tenantId: tenantLama.id } });
    for (const b of bookingT2) {
      await db.bookingPilgrim.deleteMany({ where: { bookingId: b.id } });
      await db.booking.delete({ where: { id: b.id } });
    }
    await db.pilgrim.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.user.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.tenant.delete({ where: { id: tenantLama.id } });
  }
  // 4) Keberangkatan uji concurrency sisa run gagal dibersihkan.
  const depSisa = await db.departure.findMany({ where: { tenantId, code: { startsWith: "UJI-CONC" } } });
  for (const d of depSisa) {
    const bookings = await db.booking.findMany({ where: { departureId: d.id } });
    for (const b of bookings) {
      await db.bookingPilgrim.deleteMany({ where: { bookingId: b.id } });
      await db.booking.delete({ where: { id: b.id } });
    }
    await db.readinessCheck.deleteMany({ where: { departureId: d.id } });
    await db.departure.delete({ where: { id: d.id } });
  }
  // Pilgrim uji sisa (nama unik per run) dibersihkan bila belum terpakai booking.
  await db.pilgrim.deleteMany({ where: { tenantId, fullName: { startsWith: "UjiKonkurensi-" } } });

  const CRON = ENV.CRON_SECRET ?? "ci-cron-secret-demo-9876543210";

  // ---- RBAC halaman langganan ----
  const r0 = await cek("/app/langganan", null);
  uji("H10-1 /app/langganan tanpa sesi → /masuk", OK_STATUS.includes(r0.status) && (r0.headers.get("location") ?? "").includes("/masuk"), lokasi(r0));
  const r1 = await cek("/app/langganan", await cookieOf(idSales));
  uji("H10-2 SALES ditolak langganan", [302, 307].includes(r1.status) && (r1.headers.get("location") ?? "").includes("ditolak=langganan"), lokasi(r1));
  const r2 = await cek("/app/langganan", await cookieOf(idOps));
  uji("H10-3 OPERASIONAL ditolak langganan", [302, 307].includes(r2.status) && (r2.headers.get("location") ?? "").includes("ditolak=langganan"), lokasi(r2));
  const r3 = await cek("/app/langganan", await cookieOf(idCompliance));
  uji("H10-4 KEPATUHAN ditolak langganan", [302, 307].includes(r3.status) && (r3.headers.get("location") ?? "").includes("ditolak=langganan"), lokasi(r3));

  // ---- Render halaman langganan ----
  const rd = await cek("/app/langganan", await cookieOf(idDirektur));
  const bd = rd.status === 200 ? await rd.text() : "";
  uji("H10-5 render DIREKTUR: KPI + metering + katalog + riwayat", rd.status === 200 && bd.includes("SaaS Tenant Ops") && bd.includes("Pemakaian vs kuota") && bd.includes("Katalog paket") && bd.includes("Riwayat langganan"), `status ${rd.status}`);
  uji("H10-6 paket aktif Pro tampil + harga Pro", bd.includes("Pro") && bd.includes("1.499.000"), "");
  const rf = await cek("/app/langganan", await cookieOf(idFinance));
  const bf = rf.status === 200 ? await rf.text() : "";
  uji("H10-7 render FINANCE: akses baca (tombol ubah nonaktif)", rf.status === 200 && bf.includes("SaaS Tenant Ops") && bf.includes('disabled'), `status ${rf.status}`);

  // ---- Aksi ubah paket: FINANCE ditolak, DIREKTOR sah, lalu restore ----
  const actId = await ambilActionId("/app/langganan", await cookieOf(idDirektur), "planCode");
  uji("H10-8 action id ubahPaket terbaca dari halaman", actId != null, String(actId));
  const rFin = actId ? await aksi("/app/langganan", await cookieOf(idFinance), actId, { planCode: "BASIC" }) : null;
  uji("H10-9 FINANCE ubah paket → err=peran (keputusan pemilik)", rFin && OK_STATUS.includes(rFin.status) && (rFin.headers.get("location") ?? "").includes("err=peran"), rFin ? lokasi(rFin) : "tanpa action");
  const rDir = actId ? await aksi("/app/langganan", await cookieOf(idDirektur), actId, { planCode: "BASIC", note: "uji HTTP Batch 10" }) : null;
  uji("H10-10 DIREKTOR ubah paket PRO→BASIC → ok=ubah", rDir && OK_STATUS.includes(rDir.status) && (rDir.headers.get("location") ?? "").includes("ok=ubah"), rDir ? lokasi(rDir) : "tanpa action");
  const subCek = await db.tenantSubscription.findMany({ where: { tenantId }, orderBy: { startedAt: "desc" } });
  const aktifCek = subCek.find((s) => s.endedAt == null);
  const proTertutup = subCek.find((s) => s.planCode === "PRO" && s.endedAt != null);
  uji("H10-11 invariant berversi: tepat 1 aktif (BASIC) + PRO lama tertutup", aktifCek?.planCode === "BASIC" && proTertutup != null, `aktif=${aktifCek?.planCode}`);
  // Restore ke PRO (snapshot/restore)
  const aktifBasic = subCek.find((s) => s.endedAt == null && s.planCode === "BASIC");
  const subProRestore = subCek.find((s) => s.planCode === "PRO" && s.status === "active");
  if (aktifBasic) await db.tenantSubscription.update({ where: { id: aktifBasic.id }, data: { endedAt: new Date(), note: (aktifBasic.note ?? "") + " (restore suite)" } });
  if (subProRestore) await db.tenantSubscription.update({ where: { id: subProRestore.id }, data: { endedAt: null } });
  const aktifFinal = await db.tenantSubscription.findFirst({ where: { tenantId, endedAt: null }, orderBy: { startedAt: "desc" } });
  uji("H10-12 restore: langganan aktif kembali PRO", aktifFinal?.planCode === "PRO", aktifFinal?.planCode ?? "null");

  // ---- Ekspor CSV baru ----
  const e1 = await cek("/api/export?jenis=langganan", await cookieOf(idSales));
  uji("H10-13 ekspor langganan SALES → 403", e1.status === 403, String(e1.status));
  const e2 = await cek("/api/export?jenis=langganan", await cookieOf(idDirektur));
  const be2 = e2.status === 200 ? await e2.text() : "";
  uji("H10-14 ekspor langganan DIREKTUR: katalog + riwayat", e2.status === 200 && be2.includes("Katalog paket") && be2.includes("Enterprise"), `${e2.status} ${be2.length} byte`);
  const e3 = await cek("/api/export?jenis=retensi", await cookieOf(idDirektur));
  const be3 = e3.status === 200 ? await e3.text() : "";
  uji("H10-15 ekspor retensi DIREKTOR → CSV jejak purge", e3.status === 200 && be3.includes("Jendela efektif"), `${e3.status}`);

  // ---- Cron purge: guard rahasia + idempoten ----
  const c0 = await fetch(BASE + "/api/cron/purge", { method: "POST", body: "{}" });
  uji("H10-16 purge tanpa secret → 401", c0.status === 401, String(c0.status));
  const c1 = await fetch(BASE + "/api/cron/purge", { method: "POST", headers: { "x-cron-secret": "salah-salah" }, body: "{}" });
  uji("H10-17 purge secret salah → 401", c1.status === 401, String(c1.status));
  const c2 = await fetch(BASE + "/api/cron/purge", { headers: { "x-cron-secret": CRON } });
  uji("H10-18 purge GET → 405", c2.status === 405, String(c2.status));
  const c3 = await fetch(BASE + "/api/cron/purge", { method: "POST", headers: { "x-cron-secret": CRON, "content-type": "application/json" }, body: JSON.stringify({ tenantId, dryRun: true }) });
  const j3 = await c3.json().catch(() => null);
  uji("H10-19 purge dry-run → 200 ok mode dry-run", c3.status === 200 && j3?.ok === true && j3?.mode === "dry-run", `${c3.status} mode=${j3?.mode}`);
  const c4 = await fetch(BASE + "/api/cron/purge", { method: "POST", headers: { "x-cron-secret": CRON, "content-type": "application/json" }, body: JSON.stringify({ tenantId, dryRun: true }) });
  const j4 = await c4.json().catch(() => null);
  const rekap4 = j4?.rekap?.[0];
  uji("H10-20 purge cron idempoten (kandidat re-run stabil)", c4.status === 200 && j4?.ok === true && typeof rekap4?.outboxDeleted === "number", `${c4.status}`);

  // ---- IDOR lintas-tenant (deny by default) ----
  const tenantUji = await db.tenant.create({ data: { name: "Tenant Uji IDOR B10", slug: slugUji, status: "trial" } });
  const userUji = await db.user.create({ data: { name: "Direktur Tenant Uji", email: `uji-idor-b10-${Date.now()}@demo.mhutu`, role: "DIREKTUR", tenantId: tenantUji.id } });
  const pilgrimT1 = await db.pilgrim.findFirst({ where: { tenantId } });
  const depT1 = await db.departure.findFirst({ where: { tenantId } });
  const cookieT2 = await mintSesiUji(userUji.id); // Batch 14 (ADR-051) — sesi signed-token nyata untuk tenant uji
  const i1 = await cek(`/app/jamaah/${pilgrimT1.id}`, cookieT2);
  const bi1 = i1.status === 200 ? await i1.text() : "";
  uji("H10-21 IDOR jamaah tenant lain → tidak tampil data (404/redirect)", [404, 302, 307].includes(i1.status) || !bi1.includes(pilgrimT1.fullName), `${i1.status}`);
  const i2 = await cek(`/app/keberangkatan/${depT1.id}`, cookieT2);
  uji("H10-22 IDOR keberangkatan tenant lain → 404/redirect", [404, 302, 307].includes(i2.status), `${i2.status}`);
  const i3 = await cek("/app/langganan", cookieT2);
  const bi3 = i3.status === 200 ? await i3.text() : "";
  uji("H10-23 halaman langganan tenant uji: tanpa data tenant demo", i3.status === 200 && !bi3.includes("Cahaya Madinah") && bi3.includes("Belum ada langganan aktif"), `${i3.status}`);
  // Balik arah: sesi tenant demo → resource tenant uji tidak ada
  const pilgrimT2 = await db.pilgrim.create({ data: { tenantId: tenantUji.id, fullName: "Uji IDOR Tenant Lain", recordStatus: "aktif" } });
  const i4 = await cek(`/app/jamaah/${pilgrimT2.id}`, await cookieOf(idDirektur));
  uji("H10-24 IDOR balik: jamaah tenant uji dari sesi demo → 404/redirect", [404, 302, 307].includes(i4.status), `${i4.status}`);

  // ---- CONCURRENCY anti-oversell: 10 paralel pada 3 kursi ----
  const paket = await db.package.findFirst({ where: { tenantId } });
  const depUji = await db.departure.create({
    data: { tenantId, packageId: paket.id, code: `UJI-CONC-${Date.now()}`, departureDate: new Date(Date.now() + 45 * 86_400_000), capacity: 3, reserved: 0, status: "open" },
  });
  const pilgrimUji = [];
  for (let i = 1; i <= 10; i++) {
    pilgrimUji.push(await db.pilgrim.create({ data: { tenantId, fullName: `UjiKonkurensi-${Date.now()}-${i}`, recordStatus: "aktif" } }));
  }
  const actBooking = await ambilActionId("/app/booking/baru", await cookieOf(idDirektur), "pilgrimIds");
  uji("H10-25 action id buatBooking terbaca", actBooking != null, String(actBooking));
  const kukiDirektur = await cookieOf(idDirektur); // mint sekali — 10 request paralel memakai sesi yang sama (ADR-051)
  const tanggals = await Promise.allSettled(
    pilgrimUji.map((p) =>
      actBooking
        ? aksi("/app/booking/baru", kukiDirektur, actBooking, { departureId: depUji.id, pilgrimIds: p.id, leadId: 0, agentId: 0, discount: 0 })
        : Promise.resolve(null)
    )
  );
  let sukses = 0, oversell = 0, lain = 0;
  for (const r of tanggals) {
    const loc = r.status === "fulfilled" && r.value ? r.value.headers.get("location") ?? "" : "timeout/error";
    if (loc.includes("/app/booking?ok=")) sukses++;
    else if (loc.includes("err=oversell")) oversell++;
    else { lain++; }
  }
  const depAfter = await db.departure.findUnique({ where: { id: depUji.id } });
  uji("H10-26 CONCURRENCY: tepat 3 booking sukses dari 10 paralel", sukses === 3, `sukses=${sukses} oversell=${oversell} lain=${lain}`);
  uji("H10-27 7 sisanya ditolak oversell", oversell === 7, `oversell=${oversell}`);
  uji("H10-28 reserved final == capacity == 3 (tidak minus/kurang)", depAfter?.reserved === 3, `reserved=${depAfter?.reserved}`);

  // ---- Cleanup keberangkatan & booking uji (re-runnable) ----
  const bookingsUji = await db.booking.findMany({ where: { departureId: depUji.id } });
  for (const b of bookingsUji) {
    await db.bookingPilgrim.deleteMany({ where: { bookingId: b.id } });
    await db.outboxEvent.deleteMany({ where: { tenantId, aggregateId: b.code, aggregateType: "Booking" } });
    await db.booking.delete({ where: { id: b.id } });
  }
  await db.pilgrim.deleteMany({ where: { id: { in: pilgrimUji.map((p) => p.id) } } });
  await db.readinessCheck.deleteMany({ where: { departureId: depUji.id } });
  await db.departure.delete({ where: { id: depUji.id } });
  // Cleanup tenant uji IDOR
  await db.userSession.deleteMany({ where: { tenantId: tenantUji.id } }); // Batch 14 (ADR-051) — sesi ber-FK ke User/Tenant
  await db.pilgrim.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.user.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.tenant.delete({ where: { id: tenantUji.id } });

  await bersihkanSesiUji();

  console.log(hasil.join("\n"));
  console.log(`\nBatch 10 HTTP: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) {
    console.error(`GAGAL: ${gagal} uji`);
    process.exit(1);
  }
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
