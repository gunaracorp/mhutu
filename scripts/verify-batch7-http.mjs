// ============================================================
// Verifikasi Batch 7 — HTTP-level (butuh server produksi berjalan)
// Rooming/bus (ADR-031), scanner bagasi, struktur komisi (ADR-032),
// SPT PPh 23 format umum, ekspor baru + RBAC.
// Jalankan: npm start, lalu node scripts/verify-batch7-http.mjs
// ============================================================
import fs from "fs";

import { createHash, createHmac, randomBytes, scryptSync } from "crypto";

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

// POST server action via progressive enhancement: ambil $ACTION_ID_* dari HTML form
// yang memuat marker tertentu, lalu POST multipart ke URL halaman.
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
  const loc = res.headers.get("location") ?? "";
  return `${res.status} ${loc}`;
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
  const _idDirektur = byRole("DIREKTUR");
  const idFinance = byRole("FINANCE");
  const idSales = byRole("SALES");
  const idOps = byRole("OPERASIONAL");
  const cookieOf = (userId) => mintSesiUji(userId);
  const tenantId = (await db.user.findUnique({ where: { id: idOps } })).tenantId;

  const dep = await db.departure.findFirst({ where: { code: "UMR-0101" } });
  const pax = await db.bookingPilgrim.findMany({
    where: { booking: { tenantId, departureId: dep.id }, status: "ikut" },
    orderBy: { id: "asc" },
    take: 3,
  });
  if (pax.length < 3) { console.error("Seed rooming kurang — jalankan npm run seed."); process.exit(1); }

  // ---- Akses & RBAC halaman baru ----
  const r1 = await cek("/app/rooming", null);
  uji("H7-1 /app/rooming tanpa sesi → redirect /masuk", [301, 302, 307, 308].includes(r1.status) && (r1.headers.get("location") ?? "").includes("/masuk"), lokasi(r1));

  const r2 = await cek("/app/rooming", await cookieOf(idOps));
  const b2 = r2.status === 200 ? await r2.text() : "";
  // catatan: "&" dirender "&amp;" di HTML — asersi pakai potongan tanpa ampersand
  uji("H7-2 /app/rooming render OPERASIONAL (form + tabel)", r2.status === 200 && b2.includes("Penugasan Bus") && b2.includes("Okupansi kamar"), `status ${r2.status}`);

  const r3 = await cek("/app/rooming", await cookieOf(idSales));
  uji("H7-3 SALES ditolak dari /app/rooming (deny-by-default)", [302, 307].includes(r3.status) && (r3.headers.get("location") ?? "").includes("ditolak=rooming"), lokasi(r3));

  const r4 = await cek("/app/scan-bagasi", await cookieOf(idOps));
  const b4 = r4.status === 200 ? await r4.text() : "";
  uji("H7-4 /app/scan-bagasi render OPERASIONAL (manual + senior)", r4.status === 200 && b4.includes("Scanner Bagasi") && b4.includes("Mode senior"), `status ${r4.status}`);

  const r5 = await cek("/app/scan-bagasi", await cookieOf(idSales));
  uji("H7-5 SALES ditolak dari /app/scan-bagasi", [302, 307].includes(r5.status) && (r5.headers.get("location") ?? "").includes("ditolak=scan"), lokasi(r5));

  const r6 = await cek("/app/komisi/struktur", await cookieOf(idFinance));
  const b6 = r6.status === 200 ? await r6.text() : "";
  uji("H7-6 /app/komisi/struktur render FINANCE", r6.status === 200 && b6.includes("Struktur Komisi Multi-Level") && b6.includes("Rantai struktur"), `status ${r6.status}`);

  const r7 = await cek("/app/komisi/struktur", await cookieOf(idOps));
  uji("H7-7 OPERASIONAL ditolak dari struktur komisi", [302, 307].includes(r7.status) && (r7.headers.get("location") ?? "").includes("ditolak=struktur"), lokasi(r7));

  // ---- Ekspor baru + RBAC ----
  const e1 = await cek(`/api/export?jenis=rooming&departure=${dep.id}`, await cookieOf(idOps));
  const buf1 = e1.status === 200 ? Buffer.from(await e1.arrayBuffer()) : Buffer.alloc(0);
  const bomOk = buf1.length > 3 && buf1[0] === 0xef && buf1[1] === 0xbb && buf1[2] === 0xbf;
  const t1 = buf1.toString("utf8");
  uji("H7-8 ekspor rooming (OPERASIONAL) CSV+BOM+TOTAL", e1.status === 200 && bomOk && t1.includes("TOTAL") && t1.includes("Kamar"), `status ${e1.status}, ${buf1.length} byte, bom=${bomOk}`);
  const e2 = await cek(`/api/export?jenis=rooming&departure=${dep.id}`, await cookieOf(idFinance));
  uji("H7-9 ekspor rooming ditolak untuk FINANCE (403)", e2.status === 403, `status ${e2.status}`);

  const e3 = await cek("/api/export?jenis=spt23", await cookieOf(idFinance));
  const t3 = e3.status === 200 ? await e3.text() : "";
  uji("H7-10 ekspor SPT PPh 23 (FINANCE) berisi disclaimer format umum + TOTAL",
    e3.status === 200 && t3.includes("FORMAT UMUM MHUTU") && t3.includes("PPh 23 Dipotong") && t3.includes("TOTAL"), `status ${e3.status}, ${t3.length} byte`);
  const e4 = await cek("/api/export?jenis=spt23", await cookieOf(idOps));
  uji("H7-11 ekspor SPT ditolak untuk OPERASIONAL (403)", e4.status === 403, `status ${e4.status}`);

  const p8 = await cek("/app/pajak", await cookieOf(idFinance));
  const b8 = p8.status === 200 ? await p8.text() : "";
  uji("H7-12 /app/pajak memuat rekap SPT Masa (format umum)", p8.status === 200 && b8.includes("Rekap SPT Masa PPh 23"), `status ${p8.status}`);

  // ---- E2E rooming: kapasitas keras via server action ----
  // Simpan posisi asli utk dipulihkan di cleanup agar invarian seed (S7) tetap utuh.
  const snapRoom = await db.roomAssignment.findMany({ where: { departureId: dep.id, bookingPilgrimId: { in: pax.map((p) => p.id) } } });
  const snapBus = await db.busAssignment.findMany({ where: { departureId: dep.id, bookingPilgrimId: { in: pax.map((p) => p.id) } } });
  const roomAid = await ambilActionId(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), 'name="roomType"');
  uji("H7-13 form rooming menampilkan action id (progressive enhancement)", Boolean(roomAid));
  const rA = await aksi("/app/rooming", await cookieOf(idOps), roomAid, { departureId: dep.id, bookingPilgrimId: pax[0].id, roomNo: "799", roomType: "double", hotelName: "Uji E2E" });
  const rB = await aksi("/app/rooming", await cookieOf(idOps), roomAid, { departureId: dep.id, bookingPilgrimId: pax[1].id, roomNo: "799", roomType: "double", hotelName: "Uji E2E" });
  const rC = await aksi("/app/rooming", await cookieOf(idOps), roomAid, { departureId: dep.id, bookingPilgrimId: pax[2].id, roomNo: "799", roomType: "double", hotelName: "Uji E2E" });
  uji("H7-14 kamar double: pax1 masuk (1/2) → ok=kamar", rA.status === 303 && (rA.headers.get("location") ?? "").includes("ok=kamar"), lokasi(rA));
  uji("H7-15 kamar double: pax2 masuk (2/2 penuh) → ok=kamar", rB.status === 303 && (rB.headers.get("location") ?? "").includes("ok=kamar"), lokasi(rB));
  uji("H7-16 kamar double: pax3 DITOLAK — kapasitas keras err=kamar_penuh", rC.status === 303 && (rC.headers.get("location") ?? "").includes("err=kamar_penuh"), lokasi(rC));

  const busAid = await ambilActionId(`/app/rooming?departure=${dep.id}`, await cookieOf(idOps), 'name="seatNo"');
  const bA = await aksi("/app/rooming", await cookieOf(idOps), busAid, { departureId: dep.id, bookingPilgrimId: pax[0].id, busNo: "BUS-99", seatNo: 1, plateNo: "B 99 UJI", driverName: "Pak Uji" });
  const bB = await aksi("/app/rooming", await cookieOf(idOps), busAid, { departureId: dep.id, bookingPilgrimId: pax[1].id, busNo: "BUS-99", seatNo: 1 });
  const bC = await aksi("/app/rooming", await cookieOf(idOps), busAid, { departureId: dep.id, bookingPilgrimId: pax[1].id, busNo: "BUS-99", seatNo: 45 });
  uji("H7-17 bus BARU: pax1 kursi 1 → ok=bus", bA.status === 303 && (bA.headers.get("location") ?? "").includes("ok=bus"), lokasi(bA));
  uji("H7-18 kursi sama diambil penumpang lain → err=kursi_dipakai", bB.status === 303 && (bB.headers.get("location") ?? "").includes("err=kursi_dipakai"), lokasi(bB));
  uji("H7-19 kursi > capacity (45 > 44) → err=isi", bC.status === 303 && (bC.headers.get("location") ?? "").includes("err=isi"), lokasi(bC));

  // ---- E2E struktur: anti-siklus via server action ----
  const stAid = await ambilActionId("/app/komisi/struktur", await cookieOf(idFinance), 'name="uplineAgentId"');
  const agents = await db.agent.findMany({ orderBy: { code: "asc" } });
  const ag = Object.fromEntries(agents.map((a) => [a.code, a.id]));
  const sA = await aksi("/app/komisi/struktur", await cookieOf(idFinance), stAid, { agentId: ag["AG-002"], uplineAgentId: ag["AG-003"], level: 2, bps: 30, note: "uji siklus" });
  uji("H7-20 struktur ber-siklus (AG-002 L2→AG-003) DITOLAK → err=siklus", sA.status === 303 && (sA.headers.get("location") ?? "").includes("err=siklus"), lokasi(sA));
  const sB = await aksi("/app/komisi/struktur", await cookieOf(idFinance), stAid, { agentId: ag["AG-003"], uplineAgentId: ag["AG-001"], level: 2, bps: 15, note: "uji rantai sah" });
  uji("H7-21 struktur sah (AG-003 L2→AG-001) → ok=simpan", sB.status === 303 && (sB.headers.get("location") ?? "").includes("ok=simpan"), lokasi(sB));

  // ---- E2E scanner: TAG DEDIKASI — jangan sentuh tag seed UMR-2611 agar rantai B-7 tetap utuh ----
  const tag = await db.bagTag.create({ data: {
    tenantId, departureId: dep.id, pilgrimId: pax[0].pilgrimId,
    code: `BAG-UJI-${Date.now()}`,
    qrPayload: `mhutu-bag-v1|BAG-UJI-${Date.now()}|UJI`,
  } });
  const scAid = await ambilActionId("/app/scan-bagasi", await cookieOf(idOps), 'name="target"');
  const scA = await aksi("/app/scan-bagasi", await cookieOf(idOps), scAid, { payload: tag.qrPayload, target: "di_scan_masuk", note: "uji e2e scanner" });
  uji("H7-22 scanner manual (payload kanonik) → 303 ok=<code>", scA.status === 303 && (scA.headers.get("location") ?? "").includes(`ok=${encodeURIComponent(tag.code)}`), lokasi(scA));
  const scB = await aksi("/app/scan-bagasi", await cookieOf(idOps), scAid, { payload: tag.code, target: "di_scan_masuk" });
  uji("H7-23 pindai ulang tahap sama → DITOLAK err=kustodi (state machine)", scB.status === 303 && (scB.headers.get("location") ?? "").includes("err=kustodi"), lokasi(scB));
  const tagCek = await db.bagTag.findUnique({ where: { id: tag.id } });
  const scanCount = await db.bagScan.count({ where: { tagId: tag.id } });
  uji("H7-24 status tag maju + scan append-only terekam", tagCek.status === "di_scan_masuk" && scanCount >= 1, `status=${tagCek.status}, scan=${scanCount}`);

  // ---- Pembersihan uji: pulihkan posisi asli + hapus artefak uji ----
  for (const r of snapRoom) {
    await db.roomAssignment.upsert({
      where: { tenantId_departureId_bookingPilgrimId: { tenantId: r.tenantId, departureId: r.departureId, bookingPilgrimId: r.bookingPilgrimId } },
      create: { tenantId: r.tenantId, departureId: r.departureId, bookingPilgrimId: r.bookingPilgrimId, roomNo: r.roomNo, roomType: r.roomType, hotelName: r.hotelName, assignedByName: r.assignedByName, assignedRole: r.assignedRole },
      update: { roomNo: r.roomNo, roomType: r.roomType, hotelName: r.hotelName, assignedByName: r.assignedByName, assignedRole: r.assignedRole },
    });
  }
  for (const b of snapBus) {
    await db.busAssignment.upsert({
      where: { tenantId_departureId_bookingPilgrimId: { tenantId: b.tenantId, departureId: b.departureId, bookingPilgrimId: b.bookingPilgrimId } },
      create: { tenantId: b.tenantId, departureId: b.departureId, bookingPilgrimId: b.bookingPilgrimId, busNo: b.busNo, seatNo: b.seatNo, plateNo: b.plateNo, driverName: b.driverName, capacity: b.capacity, assignedByName: b.assignedByName, assignedRole: b.assignedRole },
      update: { busNo: b.busNo, seatNo: b.seatNo, plateNo: b.plateNo, driverName: b.driverName, capacity: b.capacity, assignedByName: b.assignedByName, assignedRole: b.assignedRole },
    });
  }
  await db.roomAssignment.deleteMany({ where: { departureId: dep.id, roomNo: "799" } });
  await db.busAssignment.deleteMany({ where: { departureId: dep.id, busNo: "BUS-99" } });
  await db.commissionStructure.deleteMany({ where: { tenantId, agentId: ag["AG-003"], level: 2 } });
  await db.bagScan.deleteMany({ where: { tagId: tag.id } });
  await db.bagTag.delete({ where: { id: tag.id } });
  const postKamar = await db.roomAssignment.count({ where: { departureId: dep.id, bookingPilgrimId: { in: pax.map((x) => x.id) } } });
  const postBus = await db.busAssignment.count({ where: { departureId: dep.id, bookingPilgrimId: { in: pax.map((x) => x.id) } } });
  uji("H7-25 cleanup memulihkan posisi seed (semua pax berkamar+berbus)", postKamar === pax.length && postBus === pax.length, `kamar=${postKamar}, bus=${postBus} dari ${pax.length} pax`);

  await bersihkanSesiUji();

  console.log(hasil.join("\n"));
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  await db.$disconnect();
  if (gagal > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
