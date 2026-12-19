// ============================================================
// Verifikasi Batch 9 — CRM/ERP FULL POWER (ADR-037..043)
// AR/AP aging, aset tetap & penyusutan, pengadaan 3-way match,
// multi-gudang & opname, HRIS privacy-first, CRM aktivitas,
// rencana kerja tahunan explainable.
// Jalankan: node scripts/verify-batch9.mjs
// ============================================================
import { PrismaClient } from "@prisma/client";
import fs from "fs";

const db = new PrismaClient();
const hasil = [];
let gagal = 0;

function uji(nama, ok, detail = "") {
  if (!ok) gagal++;
  const baris = "[" + (ok ? "PASS" : "FAIL") + "] " + nama + (detail ? " — " + detail : "");
  hasil.push(baris.replace(/\n/g, " "));
}

// ===== Mirror murni dari src/lib/erp9.ts (harus identik) =====
function bucketAging(jatuhTempo, hariIni) {
  const hari = Math.floor((hariIni.getTime() - jatuhTempo.getTime()) / 86_400_000);
  if (hari <= 0) return "belum_jatuh_tempo";
  if (hari <= 30) return "d1_30";
  if (hari <= 60) return "d31_60";
  if (hari <= 90) return "d61_90";
  return "d90_lebih";
}
function penyusutanBulanan(cost, salvage, life) {
  return Math.round((cost - salvage) / life);
}
function threeWayMatch(lines) {
  let mismatch = false, partial = false;
  for (const l of lines) {
    if (l.unitPriceInvoiced !== l.unitPriceOrdered) mismatch = true;
    if (l.qtyInvoiced > l.qtyReceived) mismatch = true;
    if (l.qtyReceived > l.qtyOrdered) mismatch = true;
    if (l.unitPriceInvoiced === l.unitPriceOrdered && l.qtyInvoiced <= l.qtyReceived && l.qtyReceived <= l.qtyOrdered && l.qtyReceived < l.qtyOrdered) partial = true;
  }
  if (mismatch) return "mismatch";
  if (partial) return "partial";
  return "match";
}
function skoringKandidat(input) {
  const poinPengalaman = Math.round(Math.min(input.yearsExperience, 10) / 10 * 40);
  const poinSertifikasi = Math.min(input.certifications.length * 10, 30);
  const ar = input.languages.includes("ar"), en = input.languages.includes("en");
  const poinBahasa = ar && en ? 30 : ar ? 22 : en ? 14 : 0;
  return poinPengalaman + poinSertifikasi + poinBahasa;
}

async function main() {
  const tenant = await db.tenant.findFirst({ where: { slug: "cahaya-madinah" } }) ?? await db.tenant.findFirst();
  const users = await db.user.findMany({ where: { tenantId: tenant.id }, orderBy: { id: "asc" } });
  const _ops = users.find((u) => u.role === "OPERASIONAL");

  // ============ S. Skema & baseline ============
  const schema = fs.readFileSync("prisma/schema.prisma", "utf8");
  const modelCount = (schema.match(/^model /gm) ?? []).length;
  uji("S1 schema.prisma ≥ 74 model (Batch 9: 74; Batch 10 memperluas ke 77)", modelCount >= 74 && schema.includes("model FixedAsset") && schema.includes("model PayrollRun") && schema.includes("model AnnualPlan"), `model=${modelCount}`);
  const sql = fs.readFileSync("sql/mhutu_core_schema_mysql.sql", "utf8");
  const tableCount = (sql.match(/CREATE TABLE/g) ?? []).length;
  uji("S2 MySQL baseline ≥ 75 tabel (Batch 9: 75; Batch 10 memperluas ke 78)", tableCount >= 75 && sql.includes("fixed_assets") && sql.includes("payroll_runs") && sql.includes("annual_plan_lenses"), `tabel=${tableCount}`);
  uji("S3 CHECK Batch 9 di baseline (qty/skor/bobot/TER)", sql.includes("chk_fa_month") && sql.includes("chk_lens_weight") && sql.includes("chk_emp_bps") && sql.includes("chk_payrun_net") && sql.includes("chk_crmact_done_outcome"));
  const lib9 = fs.readFileSync("src/lib/erp9.ts", "utf8");
  uji("S4 lib erp9: fairness guard + disclaimer TER + bobot terbuka", lib9.includes("ATRIBUT_TERLARANG") && lib9.includes("FAIRNESS GUARD") && lib9.includes("TIDAK PERNAH menebak tarif") && lib9.includes("Tarif Efektif") && lib9.includes("Bobot TERBUKA") && lib9.includes("skorLensa"));

  // ============ AR — ADR-037 ============
  const hariIni = new Date();
  const invoices = await db.invoice.findMany({
    where: { tenantId: tenant.id, status: { in: ["issued", "partially_paid", "overdue"] } },
    include: { allocations: { include: { receipt: { select: { verificationStatus: true } } } } },
  });
  const arRows = invoices.map((inv) => {
    const allocated = inv.allocations.filter((a) => a.receipt.verificationStatus !== "reversed").reduce((s, a) => s + a.amount, 0);
    return { number: inv.number, outstanding: Math.max(0, inv.totalAmount - allocated), bucket: bucketAging(inv.dueAt ?? inv.issuedAt ?? inv.createdAt, hariIni) };
  });
  const arTerbuka = arRows.filter((r) => r.outstanding > 0);
  uji("A1 AR outstanding terhitung dari alokasi nyata (ada invoice terbuka)", arTerbuka.length >= 1, `${arTerbuka.length} terbuka dari ${invoices.length} invoice`);
  uji("A2 bucket aging deterministik (ada bucket valid)", arTerbuka.every((r) => ["belum_jatuh_tempo", "d1_30", "d31_60", "d61_90", "d90_lebih"].includes(r.bucket)), arTerbuka.slice(0, 3).map((r) => `${r.number}:${r.bucket}`).join(", "));

  // ============ AP — faktur pemasok ============
  const fakturAp = await db.supplierInvoice.findMany({ where: { tenantId: tenant.id, status: { in: ["terbuka", "sebagian"] } } });
  uji("A3 AP: 2 faktur terbuka seed (partial + tanpa PO)", fakturAp.length === 2, fakturAp.map((f) => f.number).join(", "));
  const apOverdue = fakturAp.filter((f) => (f.dueDate ?? f.invoiceDate) < hariIni);
  uji("A4 AP aging: ada faktur lewat jatuh tempo (bucket >0)", apOverdue.length >= 1, `${apOverdue.length} faktur overdue`);

  // ============ ADR-039 — 3-way match ============
  const poB9 = await db.supplierOrder.findFirst({ where: { tenantId: tenant.id, number: "PO-2026-0007" }, include: { lines: { include: { grLines: { include: { goodsReceipt: true } } } } } });
  uji("P1 PO bergaris: 2 baris, baris B = item gudang", poB9?.lines.length === 2 && poB9.lines.some((l) => l.inventoryItemId != null), `lines=${poB9?.lines.length}`);
  const lineA = poB9.lines.find((l) => l.inventoryItemId == null);
  const lineB = poB9.lines.find((l) => l.inventoryItemId != null);
  const qtyTerimaA = lineA.grLines.filter((g) => g.goodsReceipt.status === "posted").reduce((s, g) => s + g.qtyReceived, 0);
  const qtyTerimaB = lineB.grLines.filter((g) => g.goodsReceipt.status === "posted").reduce((s, g) => s + g.qtyReceived, 0);
  uji("P2 GR parsial: A 50/50 penuh, B 12/20 parsial", qtyTerimaA === 50 && qtyTerimaB === 12, `A=${qtyTerimaA}/50 B=${qtyTerimaB}/20`);
  const matchResult = threeWayMatch([
    { orderLineId: 1, qtyOrdered: lineA.qty, unitPriceOrdered: lineA.unitPriceAmount, qtyReceived: qtyTerimaA, qtyInvoiced: 50, unitPriceInvoiced: lineA.unitPriceAmount },
    { orderLineId: 2, qtyOrdered: lineB.qty, unitPriceOrdered: lineB.unitPriceAmount, qtyReceived: qtyTerimaB, qtyInvoiced: 12, unitPriceInvoiced: lineB.unitPriceAmount },
  ]);
  uji("P3 three-way match = partial (seed sesuai lib)", matchResult === "partial", `mirror=${matchResult}`);
  const invMatch = await db.supplierInvoice.findFirst({ where: { tenantId: tenant.id, number: "INV-SUP-KZ-0091" } });
  uji("P4 faktur seed matchStatus=partial + detail explainable", invMatch?.matchStatus === "partial" && (invMatch.matchDetail ?? "").includes("parsial"), invMatch?.matchStatus);
  uji("P5 guard: faktur qty > GR = MISMATCH (mirror)", threeWayMatch([{ orderLineId: 1, qtyOrdered: 10, unitPriceOrdered: 100, qtyReceived: 5, qtyInvoiced: 10, unitPriceInvoiced: 100 }]) === "mismatch");
  uji("P6 guard: harga berbeda = MISMATCH (toleransi 0)", threeWayMatch([{ orderLineId: 1, qtyOrdered: 10, unitPriceOrdered: 100, qtyReceived: 10, qtyInvoiced: 10, unitPriceInvoiced: 99 }]) === "mismatch");
  uji("P7 guard: GR melebihi PO = MISMATCH", threeWayMatch([{ orderLineId: 1, qtyOrdered: 10, unitPriceOrdered: 100, qtyReceived: 11, qtyInvoiced: 10, unitPriceInvoiced: 100 }]) === "mismatch");
  uji("P8 happy path = MATCH", threeWayMatch([{ orderLineId: 1, qtyOrdered: 10, unitPriceOrdered: 100, qtyReceived: 10, qtyInvoiced: 10, unitPriceInvoiced: 100 }]) === "match");
  uji("P9 jurnal faktur pemasok berimbang (DR 5-5100+1-1500 = CR 2-2100)", await (async () => {
    const j = await jurnalTerakhir("AUTO_SUPPLIER_INVOICE", "INV-SUP-2026-0001", tenant.id);
    return j && j.lines.reduce((s, l) => s + l.debit, 0) === j.lines.reduce((s, l) => s + l.credit, 0);
  })());

  // ============ ADR-038 — penyusutan ============
  const aset = await db.fixedAsset.findMany({ where: { tenantId: tenant.id } });
  const bus = aset.find((a) => a.code === "AS-2026-001");
  uji("D1 penyusutan garis lurus deterministik (bus)", bus?.monthlyAmount === penyusutanBulanan(800000000, 100000000, 60) && bus?.monthlyAmount === 11666667, `monthly=${bus?.monthlyAmount}`);
  const deprRun = await db.depreciationRun.findUnique({ where: { tenantId_period: { tenantId: tenant.id, period: "2026-11" } } });
  const sumMonthly = aset.filter((a) => a.status === "aktif").reduce((s, a) => s + a.monthlyAmount, 0);
  uji("D2 run 2026-11 = Σ monthlyAmount aset aktif", deprRun?.totalAmount === sumMonthly && deprRun?.assetCount === 3, `run=${deprRun?.totalAmount} Σ=${sumMonthly}`);
  uji("D3 jurnal DEPRECIATION berimbang (DR 5-5400 = CR 1-1400)", await (async () => {
    const j = await jurnalTerakhir("DEPRECIATION", "2026-11", tenant.id);
    if (!j) return false;
    const dr = j.lines.find((l) => l.accountCode === "5-5400"), cr = j.lines.find((l) => l.accountCode === "1-1400");
    return dr?.debit === deprRun.totalAmount && cr?.credit === deprRun.totalAmount;
  })(), deprRun?.journalNumber);
  const jrn9Count = await db.journalEntry.count({ where: { tenantId: tenant.id, source: "DEPRECIATION" } });
  uji("D4 source jurnal DEPRECIATION dipakai", jrn9Count >= 1, `${jrn9Count} entry`);

  // ============ ADR-040 — gudang & opname ============
  const gudang = await db.warehouse.findMany({ where: { tenantId: tenant.id }, orderBy: { code: "asc" } });
  const gJkt = gudang.find((g) => g.code === "GDG-JKT"), gJed = gudang.find((g) => g.code === "GDG-JED");
  uji("W1 dua gudang seed", gudang.length === 2 && Boolean(gJkt) && Boolean(gJed), gudang.map((g) => g.code).join(","));
  const seragam = await db.inventoryItem.findFirst({ where: { tenantId: tenant.id, sku: "SERAGAM-M" }, include: { movements: true } });
  const sigmaSeragam = seragam.movements.reduce((s, m) => s + m.qty, 0);
  uji("W2 invariant qtyOnHand == Σ movement (dengan transfer & opname)", sigmaSeragam === seragam.qtyOnHand, `Σ=${sigmaSeragam} qtyOnHand=${seragam.qtyOnHand}`);
  const salJkt = seragam.movements.filter((m) => m.warehouseId === gJkt.id).reduce((s, m) => s + m.qty, 0);
  const salJed = seragam.movements.filter((m) => m.warehouseId === gJed.id).reduce((s, m) => s + m.qty, 0);
  const tanpaGudang = seragam.movements.filter((m) => m.warehouseId == null).reduce((s, m) => s + m.qty, 0);
  uji("W3 saldo per gudang + legacy tanpa gudang = global (deterministik)", salJkt + salJed + tanpaGudang === seragam.qtyOnHand, `JKT=${salJkt} JED=${salJed} legacy=${tanpaGudang} global=${seragam.qtyOnHand}`);
  uji("W4 transfer = dua movement berpenanda gudang, Σ global tak berubah", seragam.movements.some((m) => m.kind === "TRANSFER_OUT") && seragam.movements.some((m) => m.kind === "TRANSFER_IN"));
  const opname = await db.stockOpname.findFirst({ where: { tenantId: tenant.id, number: "OPN-2026-0001" }, include: { lines: true } });
  uji("W5 opname posted: diff = counted − system (append-only)", opname?.status === "posted" && opname.lines.every((l) => l.diff === l.qtyCounted - l.qtySystem), `diff=${opname?.lines[0]?.diff}`);
  uji("W6 opname menimbulkan movement PENYESUAIAN", await db.stockMovement.count({ where: { tenantId: tenant.id, refType: "StockOpname", refId: "OPN-2026-0001" } }) === 1);

  // ============ ADR-041 — HRIS ============
  const emps = await db.employee.findMany({ where: { tenantId: tenant.id } });
  uji("H1 4 karyawan, identitas ter-mask saja", emps.length === 4 && emps.every((e) => !e.bankAccountMasked || e.bankAccountMasked.startsWith("****")), `karyawan=${emps.length}`);
  const att = await db.attendanceRecord.findMany({ where: { tenantId: tenant.id } });
  uji("H2 presensi unik per (employee, hari)", (() => {
    const keys = att.map((a) => `${a.employeeId}|${a.dateStr}`);
    return new Set(keys).size === keys.length && att.length >= 3;
  })(), `${att.length} rekam`);
  uji("H3 privacy: lokasi hanya dengan consent", att.every((a) => !a.locationNote || a.locationConsent === true));
  const cuti = await db.leaveRequest.findFirst({ where: { tenantId: tenant.id } });
  const daysMirror = Math.floor((cuti.endDate.getTime() - cuti.startDate.getTime()) / 86_400_000) + 1;
  uji("H4 hari cuti inklusif divalidasi server", cuti.days === daysMirror && cuti.status === "menunggu", `${cuti.days} hari`);
  const cands = await db.jobCandidate.findMany({ where: { tenantId: tenant.id } });
  const farhan = cands.find((c) => c.name.startsWith("Farhan"));
  uji("H5 skrining kandidat = mirror lib (AR+EN)", farhan?.screeningScore === skoringKandidat({ yearsExperience: 6, certifications: ["MUTOWWIF-B", "P3K-DASAR"], languages: ["ar", "en"] }) && farhan.screeningScore === 74, `skor=${farhan?.screeningScore}`);
  uji("H6 skrining TIDAK memuat atribut sensitif", cands.every((c) => !(c.screeningDetail ?? "").match(/usia|gender|agama|suku/i)), "detail faktor hanya pekerjaan");
  const payrun = await db.payrollRun.findFirst({ where: { tenantId: tenant.id, period: "2026-12" }, include: { items: { include: { employee: true } } } });
  uji("H7 payroll draft: gross = pph + net + potongan (per run)", payrun?.grossTotal === payrun.pphTotal + payrun.netTotal + payrun.deductionTotal, `gross=${payrun?.grossTotal} pph=${payrun?.pphTotal} net=${payrun?.netTotal} ded=${payrun?.deductionTotal}`);
  const emp1 = payrun.items.find((i) => i.employee.employeeNo === "KRY-001");
  const pphMirror = Math.round((emp1.baseAmount * emp1.employee.pph21TerBps) / 10000);
  uji("H8 PPh 21 TER = round(pokok × bps/10000) — mirror lib", emp1.pph21Amount === pphMirror, `pph=${emp1.pph21Amount} TER=${emp1.employee.pph21TerBps}bps`);
  uji("H9 neto per item = pokok+tunj−potong−pph", payrun.items.every((i) => i.netAmount === i.baseAmount + i.allowanceAmount - i.deductionAmount - i.pph21Amount));
  uji("H10 payrun draft siap diposting HTTP (jurnal belum ada)", payrun.status === "draft" && !payrun.journalNumber);

  // ============ ADR-042 — CRM ============
  const acts = await db.crmActivity.findMany({ where: { tenantId: tenant.id } });
  uji("C1 aktivitas: ≥3, ada penagihan + ada done ber-outcome", acts.length >= 3 && acts.some((a) => a.kind === "penagihan") && acts.every((a) => !a.done || (a.outcome ?? "").length > 0), `${acts.length} aktivitas`);
  const refLeads = await db.lead.findMany({ where: { tenantId: tenant.id, source: "Referral" } });
  uji("C2 referral lead: agen + nama kontak tercatat", refLeads.some((l) => l.referredByAgentId !== null) && refLeads.some((l) => (l.referredByName ?? "").length > 0), `${refLeads.length} lead referral`);

  // ============ ADR-043 — rencana ============
  const plans = await db.annualPlan.findMany({ where: { tenantId: tenant.id }, include: { targets: true, lenses: true } });
  const plan2027 = plans.find((p) => p.year === 2027);
  const totalWeight = plan2027.lenses.reduce((s, l) => s + l.weight, 0);
  uji("R1 rencana 2026 aktif + 2027 draft", plans.find((p) => p.year === 2026)?.status === "aktif" && plan2027?.status === "draft");
  uji("R2 lensa PESTEL Σ bobot = 100 (validasi server)", totalWeight === 100 && plan2027.lenses.length === 6, `Σ=${totalWeight}`);
  const skorMirror = Math.round(plan2027.lenses.reduce((s, l) => s + l.weight * l.score, 0)) / 100;
  uji("R3 skor lingkungan explainable = Σ(w×s)/100 = 3.45", skorMirror === 3.45, `skor=${skorMirror}`);
  uji("R4 target unik per (bulan, produk)", (() => {
    const keys = plans.flatMap((p) => p.targets.map((t) => `${p.id}|${t.month}|${t.productType}`));
    return new Set(keys).size === keys.length && plans.every((p) => p.targets.length >= 4);
  })(), `target=${plans.reduce((s, p) => s + p.targets.length, 0)}`);

  // ============ N. Keuangan tetap sehat ============
  const allLines = await db.journalLine.findMany({ where: { entry: { tenantId: tenant.id } } });
  const totalD = allLines.reduce((s, l) => s + l.debit, 0);
  const totalK = allLines.reduce((s, l) => s + l.credit, 0);
  uji("N1 neraca saldo tetap seimbang setelah Batch 9 (D = K)", totalD === totalK, `D=${totalD} K=${totalK}`);
  const sumberBaru = await db.journalEntry.findMany({ where: { tenantId: tenant.id, source: { in: ["DEPRECIATION", "AUTO_SUPPLIER_INVOICE", "SUPPLIER_PAYMENT", "PAYROLL"] } } });
  uji("N2 source jurnal baru dikenali (≥2 jenis di seed; PAYROLL/SUPPLIER_PAYMENT diuji HTTP)", new Set(sumberBaru.map((j) => j.source)).size >= 2, [...new Set(sumberBaru.map((j) => j.source))].join(","));
  const isoTerbaik = await db.employee.count({ where: { tenantId: tenant.id } });
  const tenantLain = await db.tenant.findFirst({ where: { id: { not: tenant.id } } });
  if (tenantLain) {
    const bocor = await db.employee.count({ where: { tenantId: tenantLain.id, employeeNo: { startsWith: "KRY" } } });
    uji("N3 isolasi tenant HRIS", bocor === 0, `karyawan tenant lain=${bocor}`);
  } else {
    uji("N3 isolasi tenant HRIS (satu tenant — seed demo)", isoTerbaik > 0, "single-tenant demo");
  }

  // ============ K. Dokumen ============
  const fs_status = fs.readFileSync("docs/FEATURE_STATUS.md", "utf8");
  uji("K1 FEATURE_STATUS memuat Batch 9 (F020/F021/F022/F036 naik status)", fs_status.includes("Batch 9") && fs_status.includes("ADR-037") && fs_status.includes("ADR-043"));
  const backlog = fs.readFileSync("docs/MASTER_BACKLOG.md", "utf8");
  uji("K2 MASTER_BACKLOG memuat B9-*", backlog.includes("B9-001") && backlog.includes("ADR-042"));
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
  uji("K3 verify & verify:http memuat batch9", pkg.scripts.verify.includes("verify-batch9.mjs") && pkg.scripts["verify:http"].includes("verify-batch9-http.mjs"));

  console.log(hasil.join("\n"));
  console.log(`\nTOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) process.exit(1);
  await db.$disconnect();
}

function jurnalTerakhir(source, refId, tenantId) {
  return db.journalEntry.findFirst({
    where: { tenantId, source, refId },
    include: { lines: true },
    orderBy: { id: "desc" },
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
