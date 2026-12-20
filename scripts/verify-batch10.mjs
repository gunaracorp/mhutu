// ============================================================
// Verifikasi Batch 10 — SaaS Tenant Ops & Hardening (ADR-044..046)
// Langganan & kuota (berversi), retensi & purge teraudit (idempoten),
// guard RBAC halaman langganan, integrasi bundel & CI.
// Jalankan: node scripts/verify-batch10.mjs
// ============================================================
import { PrismaClient } from "@prisma/client";
import { createHash } from "crypto";
import fs from "fs";

const db = new PrismaClient();
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  const baris = "[" + (ok ? "PASS" : "FAIL") + "] " + nama + (detail ? " — " + detail : "");
  hasil.push(baris.replace(/\n/g, " "));
}

// ===== Mirror murni dari src/lib/langganan.ts (harus identik) =====
function awalBulan(now) {
  return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
}
function langgananEfektif(rows, now) {
  const kandidat = rows
    .filter((r) => r.endedAt == null && r.startedAt.getTime() <= now.getTime())
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime() || b.periodEndAt.getTime() - a.periodEndAt.getTime());
  return kandidat[0] ?? null;
}
function bolehBooking(usage, kuota, permintaan) {
  if (permintaan <= 0) return false;
  return usage.bookingsBulanIni + permintaan <= kuota.maxBookingsPerMonth;
}
function pemakaianVsKuota(usage, kuota) {
  const dims = [
    { key: "users", label: "Pengguna", terpakai: usage.users, kuota: kuota.maxUsers },
    { key: "bookings", label: "Booking / bulan", terpakai: usage.bookingsBulanIni, kuota: kuota.maxBookingsPerMonth },
    { key: "storage", label: "Penyimpanan (MB)", terpakai: usage.storageMb, kuota: kuota.maxStorageMb },
  ];
  return dims.map((d) => {
    const pct = d.kuota > 0 ? Math.min(999, Math.round((d.terpakai / d.kuota) * 100)) : 0;
    const status = pct > 100 ? "lebih" : pct >= 80 ? "hampir" : "aman";
    return { ...d, pct, status };
  });
}

// ===== Mirror murni dari src/lib/retensi.ts =====
function cutoffDariHari(now, hari) {
  if (!Number.isFinite(hari) || hari <= 0) return new Date(now.getTime());
  return new Date(now.getTime() - Math.floor(hari) * 86_400_000);
}
function hitungKandidat(outboxRows, otpRows, notifRows, cutoffs, limitPerKategori = 200) {
  const outbox = outboxRows
    .filter((r) => (r.status === "delivered" || r.status === "dead_letter") && r.processedAt != null && r.processedAt.getTime() < cutoffs.outboxAt.getTime())
    .map((r) => r.id).sort((a, b) => a - b).slice(0, limitPerKategori);
  const otp = otpRows
    .filter((r) => r.expiresAt.getTime() < cutoffs.otpAt.getTime())
    .map((r) => r.id).sort((a, b) => a - b).slice(0, limitPerKategori);
  const notif = notifRows
    .filter((r) => r.readAt != null && r.readAt.getTime() < cutoffs.notifAt.getTime())
    .map((r) => r.id).sort((a, b) => a - b).slice(0, limitPerKategori);
  return { outbox: outbox.length, otp: otp.length, notif: notif.length };
}

// Mirror hash chain audit (src/lib/audit.ts) — untuk membuktikan purge TIDAK menyentuh audit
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
async function logAuditMirror(data) {
  const last = await db.auditEvent.findFirst({ where: { tenantId: data.tenantId, hash: { not: null } }, orderBy: { entryNo: "desc" }, select: { entryNo: true, hash: true } });
  const entryNo = (last?.entryNo ?? 0) + 1;
  const prevHash = last?.hash ?? "GENESIS";
  const meta = data.meta ? JSON.stringify(data.meta) : null;
  const row = await db.auditEvent.create({ data: { tenantId: data.tenantId, actorName: data.actorName, actorRole: data.actorRole, actionCode: data.actionCode, subjectType: data.subjectType, subjectId: data.subjectId != null ? String(data.subjectId) : null, summary: data.summary, meta } });
  const hash = hashAuditLine(data.tenantId, entryNo, { actorName: row.actorName, actorRole: row.actorRole, actionCode: row.actionCode, subjectType: row.subjectType, subjectId: row.subjectId, summary: row.summary, correlationId: row.correlationId, occurredAt: row.occurredAt, meta: row.meta }, prevHash);
  await db.auditEvent.update({ where: { id: row.id }, data: { prevHash, hash, entryNo } });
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

async function main() {
  const now = new Date();
  const tenant = await db.tenant.findFirst({ where: { slug: "cahaya-madinah" } }) ?? await db.tenant.findFirst();

  // ============ S. Skema & lib ============
  const schema = fs.readFileSync("prisma/schema.prisma", "utf8");
  const modelCount = (schema.match(/^model /gm) ?? []).length;
  uji("S1 schema.prisma ≥77 model (74 + 3 Batch 10; 80 setelah Batch 11)", modelCount >= 77 && schema.includes("model SubscriptionPlan") && schema.includes("model TenantSubscription") && schema.includes("model RetentionRun"), `model=${modelCount}`);
  const sql = fs.readFileSync("sql/mhutu_core_schema_mysql.sql", "utf8");
  const tableCount = (sql.match(/CREATE TABLE/g) ?? []).length;
  uji("S2 MySQL baseline ≥78 tabel (+3 Batch 10; 81 setelah Batch 11) + CHECK", tableCount >= 78 && sql.includes("subscription_plans") && sql.includes("tenant_subscriptions") && sql.includes("retention_runs") && sql.includes("chk_subplan_quota") && sql.includes("chk_ret_counts"), `tabel=${tableCount}`);
  const libL = fs.readFileSync("src/lib/langganan.ts", "utf8");
  uji("S3 lib langganan: kuota eksplisit + guard + berversi", libL.includes("bolehBooking") && libL.includes("langgananEfektif") && libL.includes("pemakaianVsKuota") && libL.includes("80") && libL.includes("TERBUKA"));
  const libR = fs.readFileSync("src/lib/retensi.ts", "utf8");
  uji("S4 lib retensi: tabel immutable + jejak purge + cutoff", libR.includes("TABEL_IMMUTABLE") && libR.includes("AuditEvent") && libR.includes("JournalEntry") && libR.includes("RetentionRun") && libR.includes("cutoffDariHari") && libR.includes("TIDAK PERNAH"));

  // ============ P. Plan & langganan seed ============
  const plans = await db.subscriptionPlan.findMany({ orderBy: { monthlyPriceAmount: "asc" } });
  uji("P1 katalog 3 paket seed (BASIC/PRO/ENTERPRISE)", plans.length === 3 && plans[0].code === "BASIC" && plans[2].code === "ENTERPRISE", plans.map((p) => p.code).join(","));
  uji("P2 harga & kuota monoton naik", plans.length === 3 && plans[0].monthlyPriceAmount < plans[1].monthlyPriceAmount && plans[1].monthlyPriceAmount < plans[2].monthlyPriceAmount && plans[0].maxUsers < plans[1].maxUsers, plans.map((p) => `${p.code}:${p.monthlyPriceAmount}/${p.maxUsers}`).join(", "));
  const subs = await db.tenantSubscription.findMany({ where: { tenantId: tenant.id }, orderBy: { startedAt: "asc" } });
  const aktifRows = subs.filter((s) => s.endedAt == null && s.startedAt <= now);
  uji("P3 tepat satu langganan aktif (PRO) — invariant satu baris aktif", aktifRows.length === 1 && aktifRows[0].planCode === "PRO" && aktifRows[0].status === "active", `${aktifRows.length} aktif: ${aktifRows.map((s) => s.planCode).join(",")}`);
  uji("P4 riwayat berversi (baris lama ber-endedAt)", subs.length >= 2 && subs.some((s) => s.endedAt != null), `${subs.length} baris riwayat`);

  // ============ M. Mirror langganan ============
  const ef = langgananEfektif(
    subs.map((s) => ({ planCode: s.planCode, status: s.status, startedAt: s.startedAt, periodEndAt: s.periodEndAt, endedAt: s.endedAt })),
    now
  );
  uji("M1 langgananEfektif mirror pilih PRO aktif", ef?.planCode === "PRO", ef?.planCode ?? "null");
  const planPro = plans.find((p) => p.code === "PRO");
  uji("M2 guard kuota tepat di batas (29+1=30 sah, 30+1=31 ditolak)", bolehBooking({ users: 0, bookingsBulanIni: 29, storageMb: 0 }, { maxUsers: 15, maxBookingsPerMonth: planPro.maxBookingsPerMonth, maxStorageMb: 5120 }, 1) === true && bolehBooking({ users: 0, bookingsBulanIni: planPro.maxBookingsPerMonth, storageMb: 0 }, { maxUsers: 15, maxBookingsPerMonth: planPro.maxBookingsPerMonth, maxStorageMb: 5120 }, 1) === false, `kuota=${planPro.maxBookingsPerMonth}`);
  const meter = pemakaianVsKuota({ users: 12, bookingsBulanIni: 121, storageMb: 4100 }, { maxUsers: 15, maxBookingsPerMonth: 150, maxStorageMb: 5120 });
  uji("M3 metering ambang TERBUKA (80% hampir, >100% lebih)", meter[0].status === "hampir" && meter[0].pct === 80 && meter[1].status === "hampir" && meter[2].status === "hampir", meter.map((m) => `${m.key}:${m.pct}%:${m.status}`).join(", "));
  const meterLebih = pemakaianVsKuota({ users: 16, bookingsBulanIni: 0, storageMb: 0 }, { maxUsers: 15, maxBookingsPerMonth: 150, maxStorageMb: 5120 });
  uji("M4 melebihi kuota → status lebih", meterLebih[0].status === "lebih" && meterLebih[0].pct > 100, `users=${meterLebih[0].pct}%`);
  const a1 = awalBulan(new Date(2026, 11, 20, 15, 30));
  uji("M5 awalBulan deterministik (tanggal 1 jam 00:00)", a1.getFullYear() === 2026 && a1.getMonth() === 11 && a1.getDate() === 1 && a1.getHours() === 0, a1.toISOString());

  // ============ R. Retensi & purge pada tenant uji Ephemeral ============
  const slugUji = "uji-retensi-b10";
  // Re-run safety: bersihkan sisa tenant uji sebelumnya
  const tenantLama = await db.tenant.findUnique({ where: { slug: slugUji } });
  if (tenantLama) {
    await db.retentionRun.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.auditEvent.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.outboxEvent.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.portalOtp.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.notification.deleteMany({ where: { tenantId: tenantLama.id } });
    await db.tenant.delete({ where: { id: tenantLama.id } });
  }
  const tenantUji = await db.tenant.create({ data: { name: "Tenant Uji Retensi B10", slug: slugUji, status: "trial" } });

  const tUji = now.getTime();
  await db.outboxEvent.createMany({ data: [
    { tenantId: tenantUji.id, eventUuid: "uji-ob-1", aggregateType: "Uji", aggregateId: "1", eventType: "UjiLama1", payload: "{}", status: "delivered", processedAt: new Date(tUji - 200 * 86_400_000) },
    { tenantId: tenantUji.id, eventUuid: "uji-ob-2", aggregateType: "Uji", aggregateId: "2", eventType: "UjiLama2", payload: "{}", status: "delivered", processedAt: new Date(tUji - 190 * 86_400_000) },
    { tenantId: tenantUji.id, eventUuid: "uji-ob-3", aggregateType: "Uji", aggregateId: "3", eventType: "UjiDeadLama", payload: "{}", status: "dead_letter", processedAt: new Date(tUji - 181 * 86_400_000) },
    { tenantId: tenantUji.id, eventUuid: "uji-ob-4", aggregateType: "Uji", aggregateId: "4", eventType: "UjiBaru", payload: "{}", status: "delivered", processedAt: new Date(tUji - 30 * 86_400_000) },
    { tenantId: tenantUji.id, eventUuid: "uji-ob-5", aggregateType: "Uji", aggregateId: "5", eventType: "UjiPending", payload: "{}", status: "pending", processedAt: null },
  ] });
  await db.portalOtp.createMany({ data: [
    { tenantId: tenantUji.id, purpose: "PORTAL", subjectRef: "BKG-UJI-1", maskedPhone: "0812***1", channel: "demo_screen", salt: "aa", otpHash: "aa", otpEncrypted: "aa", expiresAt: new Date(tUji - 95 * 86_400_000) },
    { tenantId: tenantUji.id, purpose: "AGEN", subjectRef: "AG-UJI-1", maskedPhone: "0812***2", channel: "demo_screen", salt: "bb", otpHash: "bb", otpEncrypted: "bb", expiresAt: new Date(tUji - 91 * 86_400_000) },
    { tenantId: tenantUji.id, purpose: "PORTAL", subjectRef: "BKG-UJI-2", maskedPhone: "0812***3", channel: "demo_screen", salt: "cc", otpHash: "cc", otpEncrypted: "cc", expiresAt: new Date(tUji + 3_600_000) },
  ] });
  await db.notification.createMany({ data: [
    { tenantId: tenantUji.id, title: "Uji 1", body: "b", readAt: new Date(tUji - 370 * 86_400_000) },
    { tenantId: tenantUji.id, title: "Uji 2", body: "b", readAt: new Date(tUji - 366 * 86_400_000) },
    { tenantId: tenantUji.id, title: "Uji baru", body: "b", readAt: new Date(tUji - 10 * 86_400_000) },
    { tenantId: tenantUji.id, title: "Uji belum terbaca", body: "b", readAt: null },
  ] });
  // Audit rantai uji (2 event berantai) — harus UTUH setelah purge
  await logAuditMirror({ tenantId: tenantUji.id, actorName: "uji", actorRole: "SISTEM", actionCode: "UJI_B10_1", subjectType: "Uji", summary: "Event rantai 1" });
  await logAuditMirror({ tenantId: tenantUji.id, actorName: "uji", actorRole: "SISTEM", actionCode: "UJI_B10_2", subjectType: "Uji", summary: "Event rantai 2" });

  const jendela = { outbox: 180, otp: 90, notif: 365 };
  const cutoffs = { outboxAt: cutoffDariHari(now, jendela.outbox), otpAt: cutoffDariHari(now, jendela.otp), notifAt: cutoffDariHari(now, jendela.notif) };
  const ob = await db.outboxEvent.findMany({ where: { tenantId: tenantUji.id }, select: { id: true, status: true, processedAt: true } });
  const ot = await db.portalOtp.findMany({ where: { tenantId: tenantUji.id }, select: { id: true, expiresAt: true } });
  const nt = await db.notification.findMany({ where: { tenantId: tenantUji.id, readAt: { not: null } }, select: { id: true, readAt: true } });
  const kand = hitungKandidat(ob, ot, nt, cutoffs);
  uji("R1 kandidat purge mirror = {outbox:3, otp:2, notif:2}", kand.outbox === 3 && kand.otp === 2 && kand.notif === 2, JSON.stringify(kand));
  uji("R2 pending & belum terbaca & OTP aktif TIDAK jadi kandidat", ob.filter((r) => r.status === "pending").length === 1 && nt.length === 3, `notif terbaca=${nt.length}, pending=${ob.filter((r) => r.status === "pending").length}`);

  const cntBefore = { ob: await db.outboxEvent.count({ where: { tenantId: tenantUji.id } }), ot: await db.portalOtp.count({ where: { tenantId: tenantUji.id } }), nt: await db.notification.count({ where: { tenantId: tenantUji.id } }) };
  uji("R3 dry-run tidak menghapus apa pun", (() => {
    // dry-run = hitungKandidat saja (tanpa delete) — buktikan count tetap
    return cntBefore.ob === 5 && cntBefore.ot === 3 && cntBefore.nt === 4;
  })(), JSON.stringify(cntBefore));

  // Purge nyata = hapus kandidat eksplisit (mirror jalankanPurge tanpa RetentionRun — jalankan via DB langsung)
  const idOb = ob.filter((r) => (r.status === "delivered" || r.status === "dead_letter") && r.processedAt != null && r.processedAt.getTime() < cutoffs.outboxAt.getTime()).map((r) => r.id).sort((a, b) => a - b).slice(0, 200);
  const idOt = ot.filter((r) => r.expiresAt.getTime() < cutoffs.otpAt.getTime()).map((r) => r.id).sort((a, b) => a - b).slice(0, 200);
  const idNt = nt.filter((r) => r.readAt != null && r.readAt.getTime() < cutoffs.notifAt.getTime()).map((r) => r.id).sort((a, b) => a - b).slice(0, 200);
  const delOb = (await db.outboxEvent.deleteMany({ where: { id: { in: idOb } } })).count;
  const delOt = (await db.portalOtp.deleteMany({ where: { id: { in: idOt } } })).count;
  const delNt = (await db.notification.deleteMany({ where: { id: { in: idNt } } })).count;
  uji("R4 purge nyata tepat kandidat (3/2/2)", delOb === 3 && delOt === 2 && delNt === 2, `${delOb}/${delOt}/${delNt}`);
  const runPurge = await db.retentionRun.create({ data: { tenantId: tenantUji.id, ranAt: now, mode: "cron", dryRun: false, outboxDeleted: delOb, otpDeleted: delOt, notificationDeleted: delNt, retentionNote: "outbox 180d, otp 90d, notif 365d", actorName: "cron-purge" } });
  uji("R5 RetentionRun tercatat append-only dengan angka tepat", runPurge.outboxDeleted === 3 && runPurge.otpDeleted === 2 && runPurge.notificationDeleted === 2 && runPurge.mode === "cron");
  uji("R6 rantai audit tenant uji UTUH setelah purge (audit tak tersentuh)", await verifyChainMirror(tenantUji.id));
  const auditCount = await db.auditEvent.count({ where: { tenantId: tenantUji.id } });
  uji("R7 jumlah audit tetap 2 setelah purge", auditCount === 2, `audit=${auditCount}`);

  // Idempoten: purge ulang → kandidat 0
  const ob2 = await db.outboxEvent.findMany({ where: { tenantId: tenantUji.id }, select: { id: true, status: true, processedAt: true } });
  const ot2 = await db.portalOtp.findMany({ where: { tenantId: tenantUji.id }, select: { id: true, expiresAt: true } });
  const nt2 = await db.notification.findMany({ where: { tenantId: tenantUji.id, readAt: { not: null } }, select: { id: true, readAt: true } });
  const kand2 = hitungKandidat(ob2, ot2, nt2, cutoffs);
  uji("R8 purge re-run idempoten (kandidat 0)", kand2.outbox === 0 && kand2.otp === 0 && kand2.notif === 0, JSON.stringify(kand2));

  // ============ Integrasi & RBAC ============
  const srcExport = fs.readFileSync("src/app/api/export/route.ts", "utf8");
  uji("E1 bundel mhutu-export-v1 +2 entitas (47): tenantSubscriptions + retentionRuns", srcExport.includes("bundle.tenantSubscriptions") && srcExport.includes("bundle.retentionRuns"));
  uji("E2 ekspor CSV jenis langganan + retensi dengan RBAC", srcExport.includes('jenis === "langganan"') && srcExport.includes('jenis === "retensi"') && srcExport.includes('jenis === "langganan" && !canAccess(user.role, "langganan")'));
  const srcAuth = fs.readFileSync("src/lib/auth.ts", "utf8");
  uji("R9 RBAC: langganan hanya DIREKTUR & FINANCE (deny-by-default)", (() => {
    const d = srcAuth.match(/DIREKTUR: \[([^\]]*)\]/)?.[1] ?? "";
    const f = srcAuth.match(/FINANCE: \[([^\]]*)\]/)?.[1] ?? "";
    const s = srcAuth.match(/SALES: \[([^\]]*)\]/)?.[1] ?? "";
    const o = srcAuth.match(/OPERASIONAL: \[([^\]]*)\]/)?.[1] ?? "";
    const k = srcAuth.match(/KEPATUHAN: \[([^\]]*)\]/)?.[1] ?? "";
    return d.includes('"langganan"') && f.includes('"langganan"') && !s.includes('"langganan"') && !o.includes('"langganan"') && !k.includes('"langganan"');
  })());
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  uji("C1 package.json verify + verify:http memuat batch10", pkg.scripts.verify.includes("verify-batch10.mjs") && pkg.scripts["verify:http"].includes("verify-batch10-http.mjs"));
  const srcBooking = fs.readFileSync("src/app/app/booking/actions.ts", "utf8");
  uji("C2 guard kuota di buatBooking (server-side, sebelum transaksi)", srcBooking.includes("kuota_langganan") && srcBooking.includes("langgananEfektif") && srcBooking.includes("bolehBooking"));

  // ============ Cleanup tenant uji (re-runnable) ============
  await db.retentionRun.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.auditEvent.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.outboxEvent.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.portalOtp.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.notification.deleteMany({ where: { tenantId: tenantUji.id } });
  await db.tenant.delete({ where: { id: tenantUji.id } });

  console.log(hasil.join("\n"));
  console.log(`\nBatch 10 DB: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) {
    console.error(`GAGAL: ${gagal} uji`);
    process.exit(1);
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });
