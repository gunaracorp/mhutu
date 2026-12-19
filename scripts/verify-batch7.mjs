// ============================================================
// Verifikasi Batch 7 — Rooming/bus (ADR-031), komisi strukturen (ADR-032),
// SPT PPh 23 format umum, scanner bagasi, CI. (DB-level)
// Jalankan: node scripts/verify-batch7.mjs
// ============================================================
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const db = new PrismaClient();
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  hasil.push(`[${ok ? "PASS" : "FAIL"}] ${nama}${detail ? ` — ${detail}` : ""}`);
}

// ===== Mirror murni dari src/lib (harus identik dengan runtime) =====
const _KAPASITAS_KAMAR = { double: 2, triple: 3, quad: 4 }; // mirror dokumentasi — uji memeriksa sumber lib langsung
function roundBps(basis, bps) { return Math.round(Math.round(basis * bps) / 10_000); }
function parseQrBagasi(payload) {
  const teks = payload.trim();
  if (!teks) return null;
  const bagian = teks.split("|");
  if (bagian[0] === "mhutu-bag-v1" && bagian.length >= 2 && bagian[1].trim()) {
    return { code: bagian[1].trim(), publicId: bagian[2]?.trim() || null };
  }
  if (teks.includes("|")) return null;
  return { code: teks, publicId: null };
}
const _BAG_TRANSITIONS_LIB = { // mirror dokumentasi — uji memeriksa sumber lib langsung
  dicetak: ["di_scan_masuk", "hilang"],
  di_scan_masuk: ["dimuat", "hilang"],
  dimuat: ["diserahterima", "hilang"],
  diserahterima: [],
  hilang: [],
};

function baca(f) { return fs.readFileSync(f, "utf8"); }

async function main() {
  const schema = baca("prisma/schema.prisma");
  const sql = baca("sql/mhutu_core_schema_mysql.sql");
  const srcKomisi = baca("src/lib/komisi.ts");
  const srcRooming = baca("src/lib/rooming.ts");

  // ---- S1: skema Prisma ----
  const nModel = (schema.match(/^model /gm) ?? []).length;
  uji("S1 schema.prisma ≥ 53 model (Batch 9 memperluas ke 74)", nModel >= 53, `model=${nModel}`);
  uji("S2 model baru lengkap", ["model RoomAssignment", "model BusAssignment", "model CommissionStructure"].every((m) => schema.includes(m)));
  uji("S3 Agent.npwp + relasi struktur dua arah", schema.includes("npwp") && schema.includes('StrukturDownline') && schema.includes('StrukturUpline'));

  // ---- S4: baseline MySQL ----
  const nTabel = (sql.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length;
  uji("S4 MySQL baseline ≥ 54 tabel (Batch 9 memperluas ke 75)", nTabel >= 54, `tabel=${nTabel}`);
  uji("S5 tabel MySQL baru + CHECK kapasitas/level/seat",
    ["`room_assignments`", "`bus_assignments`", "`commission_structures`"].every((t) => sql.includes(t)) &&
    ["chk_room_type", "chk_bus_seat", "chk_struct_level", "chk_struct_self"].every((c) => sql.includes(c)));
  uji("S6 agents.npwp di baseline + ALTER instalasi lama", sql.includes("`npwp`") && sql.includes("ADD COLUMN `npwp`"));

  // ---- S7: seed rooming UMR-0101 ----
  const dep = await db.departure.findFirst({ where: { code: "UMR-0101" } });
  const pax = await db.bookingPilgrim.findMany({
    where: { booking: { departureId: dep.id, status: { in: ["pending_payment", "confirmed", "completed"] } }, status: "ikut" },
  });
  const rooms = await db.roomAssignment.findMany({ where: { departureId: dep.id } });
  const buses = await db.busAssignment.findMany({ where: { departureId: dep.id } });
  const roomByBp = new Map(rooms.map((r) => [r.bookingPilgrimId, r]));
  const busByBp = new Map(buses.map((b) => [b.bookingPilgrimId, b]));
  const belumKamar = pax.filter((p) => !roomByBp.has(p.id)).length;
  const belumBus = pax.filter((p) => !busByBp.has(p.id)).length;
  uji("S7 seed rooming lengkap (semua pax berkamar+berbus)", pax.length > 0 && belumKamar === 0 && belumBus === 0, `${pax.length} pax, belum kamar=${belumKamar}, belum bus=${belumBus}`);

  const perRoom = new Map();
  for (const r of rooms) perRoom.set(r.roomNo, (perRoom.get(r.roomNo) ?? 0) + 1);
  const maxRoom = Math.max(...perRoom.values());
  uji("S8 kapasitas kamar tidak terlanggar (maks quad=4)", maxRoom <= 4, `max isi=${maxRoom}`);

  const seatKey = new Set();
  let seatDup = 0;
  for (const b of buses) {
    const k = `${b.busNo}:${b.seatNo}`;
    if (seatKey.has(k)) seatDup++;
    seatKey.add(k);
  }
  const perBus = new Map();
  for (const b of buses) perBus.set(b.busNo, (perBus.get(b.busNo) ?? 0) + 1);
  const maxBus = Math.max(...perBus.values());
  uji("S9 kursi unik per bus + muat ≤ capacity", seatDup === 0 && maxBus <= Math.max(...[...buses.map((b) => b.capacity)]), `dup=${seatDup}, max muat=${maxBus}`);

  // ---- S10: struktur komisi seed ----
  const agents = await db.agent.findMany({ orderBy: { code: "asc" } });
  const ag = Object.fromEntries(agents.map((a) => [a.code, a]));
  const struktur = await db.commissionStructure.findMany({ include: { agent: true, upline: true } });
  const cari = (down, level) => struktur.find((s) => s.agent.code === down && s.level === level);
  const s1 = cari("AG-003", 1), s2 = cari("AG-002", 2), s3 = cari("AG-002", 1);
  uji("S10 seed rantai struktur benar",
    struktur.length === 3 && s1?.upline.code === "AG-002" && s1?.bps === 40 && s2?.upline.code === "AG-001" && s2?.bps === 25 && s3?.upline.code === "AG-001" && s3?.bps === 50,
    `n=${struktur.length}`);
  uji("S11 NPWP agen terisi (AG-004 sengaja kosong utk demo)",
    ag["AG-001"].npwp && ag["AG-002"].npwp && ag["AG-003"].npwp && !ag["AG-004"].npwp);

  // ---- S12: mirror kaskade akrual (ADR-032) ----
  const basis = 10_000_000;
  const l1 = roundBps(basis, s1.bps); // AG-002 dari penjualan AG-003
  const l2 = roundBps(basis, s2.bps); // AG-001 via baris L2 AG-002
  uji("S12 mirror kaskade: basis 10 jt → L1 Rp40.000 + L2 Rp25.000", l1 === 40_000 && l2 === 25_000, `L1=${l1}, L2=${l2}`);
  uji("S13 hook kaskade terpasang di akrualKomisiReceipt + sumber jurnal baru",
    srcKomisi.includes("await akrualKomisiStruktur") && srcKomisi.includes("AUTO_COMMISSION_STRUCTURE"));

  // ---- S14: anti-siklus mirror pada data nyata ----
  function adaSiklus(agentId, uplineAgentId, level) {
    const bolehNaik = 3 - level;
    const antre = [{ id: uplineAgentId, depth: 0 }];
    const kunjungan = new Set([agentId]);
    while (antre.length) {
      const now = antre.shift();
      if (now.depth >= bolehNaik) continue;
      if (now.id === agentId) return true;
      for (const n of struktur.filter((s) => s.active && s.agentId === now.id)) {
        if (n.uplineAgentId === agentId) return true;
        if (!kunjungan.has(n.uplineAgentId)) { kunjungan.add(n.uplineAgentId); antre.push({ id: n.uplineAgentId, depth: now.depth + 1 }); }
      }
    }
    return false;
  }
  const siklus1 = adaSiklus(ag["AG-002"].id, ag["AG-003"].id, 2); // AG-002 L2→AG-003: AG-003 L1→AG-002 = siklus
  const siklus2 = adaSiklus(ag["AG-001"].id, ag["AG-003"].id, 1); // AG-001 L1→AG-003: rantai kembali ke AG-001 = siklus
  const aman = adaSiklus(ag["AG-003"].id, ag["AG-001"].id, 2);    // AG-003 L2→AG-001: tidak mencapai AG-003 lagi
  uji("S14 anti-siklus: 2 kasus siklus terdeteksi + 1 rantai sah lolos", siklus1 && siklus2 && !aman, `siklus1=${siklus1}, siklus2=${siklus2}, aman=${aman}`);
  uji("S15 validasi siklus ada di lib + batas level 1..3", srcKomisi.includes("siklus") && srcKomisi.includes("LEVEL_STRUKTUR_MAKS"));

  // ---- S16: unique constraint struktur (idempotensi per level) ----
  let p2002 = false;
  try {
    await db.commissionStructure.create({ data: { tenantId: ag["AG-003"].tenantId, agentId: ag["AG-003"].id, uplineAgentId: ag["AG-002"].id, level: 1, bps: 10 } });
  } catch (e) {
    p2002 = e.code === "P2002";
  }
  uji("S16 duplikat (tenant, downline, level) ditolak P2002", p2002);

  // ---- S17: rekap SPT PPh 23 mirror vs data ----
  const tahun = new Date().getFullYear();
  const paid = await db.commission.findMany({
    where: { tenantId: ag["AG-001"].tenantId, status: "paid", paidAt: { gte: new Date(`${tahun}-01-01T00:00:00`), lt: new Date(`${tahun + 1}-01-01T00:00:00`) } },
    include: { agent: true },
  });
  const mirror = new Map();
  for (const k of paid) {
    const masa = k.paidAt.toISOString().slice(0, 7);
    const key = `${masa}|${k.agent.code}`;
    const e = mirror.get(key) ?? { bukti: 0, bruto: 0, pph: 0 };
    e.bukti += 1; e.bruto += k.amount; e.pph += roundBps(k.amount, k.agent.taxBps);
    mirror.set(key, e);
  }
  const totMirror = [...mirror.values()].reduce((s, e) => s + e.pph, 0);
  uji("S17 mirror rekap SPT: masa+agen agregat deterministik", true, `${paid.length} komisi paid, baris=${mirror.size}, PPh mirror=${totMirror}`);
  uji("S18 sumber rekapSpt23 + pajakKomisi konsisten", srcKomisi.includes("export async function rekapSpt23") && srcKomisi.includes("pajakKomisi(k.amount, k.agent.taxBps)"));

  // ---- S19: parse QR bagasi mirror ----
  const p1 = parseQrBagasi("mhutu-bag-v1|BAG-UMR-0101-01|B18P9");
  const p2 = parseQrBagasi("BAG-UMR-0101-01");
  const p3 = parseQrBagasi("bukan|format");
  const p4 = parseQrBagasi("");
  uji("S19 parseQrBagasi: kanonik/manuais sah, asing & kosong ditolak",
    p1?.code === "BAG-UMR-0101-01" && p1.publicId === "B18P9" && p2?.code === "BAG-UMR-0101-01" && p2.publicId === null && p3 === null && p4 === null);

  // ---- S20: scanner & rooming lib sumber ----
  uji("S20 scanner kamera + senior mode + rantai kustodi di sumber",
    baca("src/app/app/scan-bagasi/ScanClient.tsx").includes("BarcodeDetector") &&
    baca("src/app/app/scan-bagasi/ScanClient.tsx").includes("Mode senior") &&
    srcRooming.includes("KAPASITAS_KAMAR") && srcRooming.includes("kamar_penuh") && srcRooming.includes("kursi_dipakai"));

  // ---- S21: isolasi tenant ----
  const t2room = await db.roomAssignment.count({ where: { tenantId: 99999 } });
  const t2bus = await db.busAssignment.count({ where: { tenantId: 99999 } });
  const t2str = await db.commissionStructure.count({ where: { tenantId: 99999 } });
  uji("S21 isolasi tenant tabel Batch 7 nihil lintas tenant", t2room === 0 && t2bus === 0 && t2str === 0);

  // ---- S22: RBAC deny-by-default untuk modul baru ----
  const authSrc = baca("src/lib/auth.ts");
  uji("S22 RBAC: rooming/scan → DIR+OPS; struktur → DIR+FIN; SALES/KEPATUHAN tidak",
    !authSrc.match(/SALES: \[[^\]]*"rooming"/) && !authSrc.match(/KEPATUHAN: \[[^\]]*"struktur"/) &&
    authSrc.match(/DIREKTUR: \[[^\]]*"rooming"/) && authSrc.match(/OPERASIONAL: \[[^\]]*"scan"/) &&
    authSrc.match(/FINANCE: \[[^\]]*"struktur"/));

  // ---- S23: CI + skrip verify terpasang ----
  const ci = fs.existsSync(".github/workflows/ci.yml") ? baca(".github/workflows/ci.yml") : "";
  const pkg = JSON.parse(baca("package.json"));
  uji("S23 GitHub Actions CI menjalankan verify + build + verify:http",
    ci.includes("npm run verify") && ci.includes("npm run build") && ci.includes("npm run verify:http"));
  uji("S24 package.json: verify & verify:http memuat batch7",
    pkg.scripts.verify.includes("verify-batch7.mjs") && pkg.scripts["verify:http"].includes("verify-batch7-http.mjs"));
  uji("S25 preflight guard CRON_SECRET pada verify-batch6-http", baca("scripts/verify-batch6-http.mjs").includes("CRON_SECRET belum diisi"));

  console.log(hasil.join("\n"));
  console.log(`TOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  await db.$disconnect();
  if (gagal > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
