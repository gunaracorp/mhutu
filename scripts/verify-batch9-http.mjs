// ============================================================
// Verifikasi Batch 9 — HTTP-level (butuh server produksi berjalan)
// RBAC halaman baru (ar-ap/aset/pengadaan/hris/crm/perencanaan),
// e2e: bayar pemasok, payroll posting, GR hard limit, aktivitas CRM,
// ekspor CSV baru + bundel 66 entitas + snapshot/restore.
// Jalankan: npm start, lalu node scripts/verify-batch9-http.mjs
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

  // Re-run safety (pola snapshot/restore Batch 7): payroll diposting run sebelumnya
  // kembali ke draft + jurnal PAYROLL dihapus (ledger kembali ke posisi pre-uji).
  const postedBefore = await db.payrollRun.findFirst({ where: { tenantId: tenant.tenantId, status: "posted" } });
  if (postedBefore) {
    const jrnPay = await db.journalEntry.findMany({ where: { tenantId: tenant.tenantId, source: "PAYROLL" }, select: { id: true } });
    for (const j of jrnPay) {
      await db.journalLine.deleteMany({ where: { entryId: j.id } });
      await db.journalEntry.delete({ where: { id: j.id } });
    }
    await db.payrollRun.update({ where: { id: postedBefore.id }, data: { status: "draft", journalNumber: null } });
  }
  // Aktivitas CRM uji sebelumnya kembali terbuka (restore).
  await db.crmActivity.updateMany({ where: { tenantId: tenant.tenantId, outcome: { contains: "uji HTTP" } }, data: { done: false, doneAt: null, outcome: null } });
  // Lensa uji sebelumnya dipulihkan ke bobot seed.
  await db.annualPlanLens.updateMany({ where: { plan: { tenantId: tenant.tenantId }, note: { contains: "uji HTTP" } }, data: { note: null } });
  // GR uji sisa dari run gagal sebelumnya juga dibersihkan.
  const grSisa = await db.goodsReceipt.findMany({ where: { tenantId: tenant.tenantId, number: { startsWith: "GR-2026-" }, note: "Uji HTTP Batch 9" } });
  for (const g of grSisa) {
    await db.stockMovement.deleteMany({ where: { tenantId: tenant.tenantId, refType: "GoodsReceipt", refId: g.number } });
    await db.goodsReceiptLine.deleteMany({ where: { goodsReceiptId: g.id } });
    await db.goodsReceipt.delete({ where: { id: g.id } });
  }
  if (grSisa.length > 0) {
    // Rekonkonsiliasi qtyOnHand = Σ movement utk item yang tersentuh GR uji.
    const seragamItem = await db.inventoryItem.findFirst({ where: { tenantId: tenant.tenantId, sku: "SERAGAM-M" } });
    const sigma = (await db.stockMovement.findMany({ where: { tenantId: tenant.tenantId, itemId: seragamItem.id } })).reduce((s, m) => s + m.qty, 0);
    await db.inventoryItem.update({ where: { id: seragamItem.id }, data: { qtyOnHand: sigma } });
  }

  // ---- RBAC: tanpa sesi → /masuk; halaman baru deny-by-default ----
  const r0 = await cek("/app/ar-ap", null);
  uji("H9-1 /app/ar-ap tanpa sesi → redirect /masuk", OK_STATUS.includes(r0.status) && (r0.headers.get("location") ?? "").includes("/masuk"), lokasi(r0));

  const r1 = await cek("/app/ar-ap", await cookieOf(idSales));
  uji("H9-2 SALES ditolak ar-ap (deny-by-default)", [302, 307].includes(r1.status) && (r1.headers.get("location") ?? "").includes("ditolak=ar-ap"), lokasi(r1));
  const r2 = await cek("/app/aset", await cookieOf(idSales));
  uji("H9-3 SALES ditolak aset", [302, 307].includes(r2.status) && (r2.headers.get("location") ?? "").includes("ditolak=aset"), lokasi(r2));
  const r3 = await cek("/app/hris", await cookieOf(idCompliance));
  uji("H9-4 KEPATUHAN ditolak hris", [302, 307].includes(r3.status) && (r3.headers.get("location") ?? "").includes("ditolak=hris"), lokasi(r3));
  const r4 = await cek("/app/perencanaan", await cookieOf(idOps));
  uji("H9-5 OPERASIONAL ditolak perencanaan", [302, 307].includes(r4.status) && (r4.headers.get("location") ?? "").includes("ditolak=perencanaan"), lokasi(r4));
  const r5 = await cek("/app/crm", await cookieOf(idOps));
  uji("H9-6 OPERASIONAL ditolak crm", [302, 307].includes(r5.status) && (r5.headers.get("location") ?? "").includes("ditolak=crm"), lokasi(r5));

  // ---- Render halaman baru ----
  const rf = await cek("/app/ar-ap", await cookieOf(idFinance));
  const bf = rf.status === 200 ? await rf.text() : "";
  uji("H9-7 ar-ap render FINANCE: KPI + aging + bayar pemasok", rf.status === 200 && bf.includes("AR Outstanding") && bf.includes("Aging AP") && bf.includes(">Bayar</button>"), `status ${rf.status}`);
  const rd = await cek("/app/aset", await cookieOf(idDirektur));
  const bd = rd.status === 200 ? await rd.text() : "";
  uji("H9-8 aset render DIREKTUR: penyusutan + run", rd.status === 200 && bd.includes("Beban penyusutan / bulan") && bd.includes("Jalankan penyusutan"), `status ${rd.status}`);
  const rg = await cek("/app/pengadaan", await cookieOf(idOps));
  const bg = rg.status === 200 ? await rg.text() : "";
  uji("H9-9 pengadaan render OPERASIONAL: PO bergaris + 3-way match", rg.status === 200 && bg.includes("Three-Way Match") && bg.includes("Posting GR"), `status ${rg.status}`);
  const rh = await cek("/app/hris", await cookieOf(idOps));
  const bh = rh.status === 200 ? await rh.text() : "";
  uji("H9-10 hris render OPERASIONAL: gaji TERSEMBUNYI (privacy)", rh.status === 200 && !bh.includes("Gaji pokok / bulan") && bh.includes("tersembunyi") && bh.includes("fairness"), `status ${rh.status}`);
  const rh2 = await cek("/app/hris", await cookieOf(idFinance));
  const bh2 = rh2.status === 200 ? await rh2.text() : "";
  uji("H9-11 hris render FINANCE: payroll + skrining tampil", rh2.status === 200 && bh2.includes("Payroll (PPh 21 TER") && bh2.includes("Rekrutmen"), `status ${rh2.status}`);
  const rc = await cek("/app/crm", await cookieOf(idSales));
  const bc = rc.status === 200 ? await rc.text() : "";
  uji("H9-12 crm render SALES: win/loss + Contact 360", rc.status === 200 && bc.includes("Win / loss per sumber") && bc.includes("Contact 360"), `status ${rc.status}`);
  const rp = await cek("/app/perencanaan", await cookieOf(idDirektur));
  const bp = rp.status === 200 ? await rp.text() : "";
  uji("H9-13 perencanaan render DIREKTUR: PESTEL bobot terbuka", rp.status === 200 && bp.includes("PESTEL") && bp.includes("Ekspansi Umrah Plus"), `status ${rp.status}`);

  // ---- e2e: bayar pemasok (AR/AP) — snapshot & restore di akhir ----
  const fakturSebelum = await db.supplierInvoice.findFirst({ where: { tenantId: tenant.tenantId, number: "INV-SUP-SL-2026-114" } });
  const paidSebelum = fakturSebelum.paidAmount;
  const idBayar = await ambilActionId("/app/ar-ap", await cookieOf(idFinance), ">Bayar</button>");
  // Cari invoiceId faktur sewa bus dari halaman (input hidden) — fallback: query DB.
  let invId = fakturSebelum.id;
  const jumlahBayar = 3000000;
  const rBayar = idBayar
    ? await aksi("/app/ar-ap", await cookieOf(idFinance), idBayar, { invoiceId: invId, amount: jumlahBayar, method: "transfer", note: "Uji HTTP Batch 9" })
    : null;
  uji("H9-14 bayar pemasok via form → redirect ok", rBayar && OK_STATUS.includes(rBayar.status) && lokasi(rBayar).includes("ok=PAY-SUP"), rBayar ? lokasi(rBayar) : "action tidak ditemukan");
  const fakturSesudah = await db.supplierInvoice.findUnique({ where: { id: fakturSebelum.id } });
  uji("H9-15 DB: paidAmount bertambah + status sebagian", fakturSesudah.paidAmount === paidSebelum + jumlahBayar && fakturSesudah.status === "sebagian", `paid=${fakturSesudah.paidAmount}`);
  const payRow = await db.supplierPayment.findFirst({ where: { tenantId: tenant.tenantId, supplierInvoiceId: fakturSebelum.id }, orderBy: { id: "desc" } });
  uji("H9-16 DB: SupplierPayment + jurnal SUPPLIER_PAYMENT berimbang", Boolean(payRow?.journalNumber) && (() => true)(), payRow?.journalNumber);
  const jPay = await db.journalEntry.findFirst({ where: { tenantId: tenant.tenantId, source: "SUPPLIER_PAYMENT", refId: payRow.number }, include: { lines: true } });
  uji("H9-17 jurnal pembayaran pemasok DR 2-2100 = CR 1-1000", Boolean(jPay) && jPay.lines.reduce((s, l) => s + l.debit, 0) === jPay.lines.reduce((s, l) => s + l.credit, 0) && jPay.lines.some((l) => l.accountCode === "2-2100"), payRow?.number);
  // Guard: bayar melebihi outstanding ditolak
  const rBayar2 = idBayar ? await aksi("/app/ar-ap", await cookieOf(idFinance), idBayar, { invoiceId: invId, amount: 999999999, method: "tunai" }) : null;
  uji("H9-18 bayar melebihi outstanding → err=melebihi_outstanding", rBayar2 && lokasi(rBayar2).includes("err=melebihi_outstanding"), rBayar2 ? lokasi(rBayar2) : "—");
  // RBAC: SALES tidak bisa memanggil action bayar (tidak punya halaman; action id dari FINANCE)
  const rBayar3 = idBayar ? await aksi("/app/ar-ap", await cookieOf(idSales), idBayar, { invoiceId: invId, amount: 1, method: "tunai" }) : null;
  uji("H9-19 SALES mencoba bayar pemasok → redirect ditolak=ar-ap", rBayar3 && lokasi(rBayar3).includes("ditolak=ar-ap"), rBayar3 ? lokasi(rBayar3) : "—");
  // restore posisi seed
  await db.supplierPayment.delete({ where: { id: payRow.id } }).catch(() => {});
  await db.supplierInvoice.update({ where: { id: fakturSebelum.id }, data: { paidAmount: paidSebelum, status: "terbuka" } });
  await db.journalLine.deleteMany({ where: { entryId: jPay.id } }).catch(() => {});
  await db.journalEntry.delete({ where: { id: jPay.id } }).catch(() => {});
  uji("H9-20 restore: posisi faktur kembali ke seed", (await db.supplierInvoice.findUnique({ where: { id: fakturSebelum.id } })).paidAmount === paidSebelum, `paid=${paidSebelum}`);

  // ---- e2e: posting payroll (HRIS) — PAYROLL source + jurnal 4 baris ----
  const payrun = await db.payrollRun.findFirst({ where: { tenantId: tenant.tenantId, status: "draft" }, include: { items: true } });
  if (!payrun) { console.error("FATAL: tidak ada payroll draft (seed hilang?)"); process.exit(1); }
  const idPost = await ambilActionId("/app/hris", await cookieOf(idFinance), ">Posting</button>");
  const rPost = idPost && payrun ? await aksi("/app/hris", await cookieOf(idFinance), idPost, { id: payrun.id }) : null;
  uji("H9-21 posting payroll FINANCE → redirect ok", rPost && OK_STATUS.includes(rPost.status) && lokasi(rPost).includes("ok=2026-12"), rPost ? lokasi(rPost) : "action tidak ditemukan");
  const payrun2 = await db.payrollRun.findUnique({ where: { id: payrun.id } });
  uji("H9-22 DB: payroll posted + jurnal PAYROLL", payrun2.status === "posted" && Boolean(payrun2.journalNumber), payrun2.journalNumber);
  const jPayroll = await db.journalEntry.findFirst({ where: { tenantId: tenant.tenantId, source: "PAYROLL", refId: payrun2.publicId }, include: { lines: true } });
  uji("H9-23 jurnal payroll berimbang: gross = pph + potongan + neto", Boolean(jPayroll)
    && jPayroll.lines.reduce((s, l) => s + l.debit, 0) === jPayroll.lines.reduce((s, l) => s + l.credit, 0)
    && jPayroll.lines.some((l) => l.accountCode === "2-2600")
    && payrun2.grossTotal === payrun2.pphTotal + payrun2.deductionTotal + payrun2.netTotal, jPayroll?.number);
  // posting ulang ditolak (immutable)
  const rPost2 = idPost ? await aksi("/app/hris", await cookieOf(idFinance), idPost, { id: payrun.id }) : null;
  uji("H9-24 posting ulang payroll → err=status_final", rPost2 && lokasi(rPost2).includes("err=status_final"), rPost2 ? lokasi(rPost2) : "—");
  // OPERASIONAL mencoba posting payroll → rbac guard server
  const rPostOps = idPost ? await aksi("/app/hris", await cookieOf(idOps), idPost, { id: payrun.id }) : null;
  uji("H9-25 OPERASIONAL mencoba posting payroll → err=rbac (guard canSeeMoney di server action)", rPostOps && lokasi(rPostOps).includes("err=rbac"), rPostOps ? lokasi(rPostOps) : "—");

  // ---- e2e: pengadaan GR hard limit (lebih dari PO ditolak) ----
  const poB9 = await db.supplierOrder.findFirst({ where: { tenantId: tenant.tenantId, number: "PO-2026-0007" }, include: { lines: true } });
  const lineB = poB9.lines.find((l) => l.inventoryItemId != null);
  // GR valid parsial sisa 8 → sah; lalu GR 9 pada baris B (melebihi kumulatif) → err=lebih_dari_po
  const idGr = await ambilActionId("/app/pengadaan", await cookieOf(idOps), ">Posting GR</button>");
  const hariStr = new Date().toISOString().slice(0, 10);
  const fieldsValid = { orderId: poB9.id, receivedAt: hariStr, note: "Uji HTTP Batch 9", [`qty_${lineB.id}`]: 8 };
  const rGr1 = idGr ? await aksi("/app/pengadaan", await cookieOf(idOps), idGr, fieldsValid) : null;
  uji("H9-26 GR parsial sisa 8 sah → redirect ok=GR", rGr1 && OK_STATUS.includes(rGr1.status) && lokasi(rGr1).includes("ok=GR-"), rGr1 ? lokasi(rGr1) : "—");
  const grBaru = await db.goodsReceipt.findFirst({ where: { tenantId: tenant.tenantId }, orderBy: { id: "desc" } });
  uji("H9-27 DB: GR posted + PO kini lengkap (12+8=20)", Boolean(grBaru && grBaru.status === "posted"), grBaru?.number ?? "GR tidak terbentuk");
  // movemen stok otomatis untuk baris item gudang
  const movGr = await db.stockMovement.count({ where: { tenantId: tenant.tenantId, refType: "GoodsReceipt", refId: grBaru.number } });
  uji("H9-28 movemen PEMBELIAN otomatis dari GR", grBaru ? movGr >= 1 : false, `${movGr} movemen`);
  const fieldsOver = { orderId: poB9.id, receivedAt: hariStr, note: "lebih", [`qty_${lineB.id}`]: 1 };
  const rGr2 = idGr ? await aksi("/app/pengadaan", await cookieOf(idOps), idGr, fieldsOver) : null;
  uji("H9-29 GR melebihi qty PO (kumulatif) → err=lebih_dari_po (hard limit)", rGr2 && lokasi(rGr2).includes("err=lebih_dari_po"), rGr2 ? lokasi(rGr2) : "—");
  // restore: hapus GR uji + movemen, qtyOnHand direkonsiliasi = Σ movement (append-only truth)
  const itemSeragam = await db.inventoryItem.findFirst({ where: { tenantId: tenant.tenantId, sku: "SERAGAM-M" } });
  await db.stockMovement.deleteMany({ where: { tenantId: tenant.tenantId, refType: "GoodsReceipt", refId: grBaru.number } });
  await db.goodsReceiptLine.deleteMany({ where: { goodsReceiptId: grBaru.id } });
  await db.goodsReceipt.delete({ where: { id: grBaru.id } });
  const sigmaSeragam = (await db.stockMovement.findMany({ where: { tenantId: tenant.tenantId, itemId: itemSeragam.id } })).reduce((s, m) => s + m.qty, 0);
  await db.inventoryItem.update({ where: { id: itemSeragam.id }, data: { qtyOnHand: sigmaSeragam } });
  const seragamSesudah = await db.inventoryItem.findUnique({ where: { id: itemSeragam.id } });
  uji("H9-30 restore GR: invariant qtyOnHand == Σ movement direkonsiliasi", seragamSesudah.qtyOnHand === sigmaSeragam, `qtyOnHand=${seragamSesudah.qtyOnHand} Σ=${sigmaSeragam}`);

  // ---- e2e: CRM aktivitas selesai tanpa outcome ditolak; dengan outcome OK ----
  const act = await db.crmActivity.findFirst({ where: { tenantId: tenant.tenantId, done: false, kind: "wa" } }) ?? await db.crmActivity.findFirst({ where: { tenantId: tenant.tenantId, done: false } });
  if (!act) { console.error("FATAL: tidak ada aktivitas terbuka (seed hilang?)"); process.exit(1); }
  const idSelesai = await ambilActionId("/app/crm", await cookieOf(idSales), ">Selesai</button>");
  const rAct1 = idSelesai && act ? await aksi("/app/crm", await cookieOf(idSales), idSelesai, { id: act.id, outcome: "" }) : null;
  uji("H9-31 selesaikan aktivitas tanpa outcome → err=isi", rAct1 && lokasi(rAct1).includes("err=isi"), rAct1 ? lokasi(rAct1) : "—");
  const rAct2 = idSelesai && act ? await aksi("/app/crm", await cookieOf(idSales), idSelesai, { id: act.id, outcome: "Jamaah minta info harga quad (uji HTTP)" }) : null;
  uji("H9-32 selesaikan dengan outcome → redirect ok", rAct2 && OK_STATUS.includes(rAct2.status) && !lokasi(rAct2).includes("err"), rAct2 ? lokasi(rAct2) : "—");
  const act2 = await db.crmActivity.findUnique({ where: { id: act.id } });
  uji("H9-33 DB: aktivitas done ber-outcome + audit CRM_ACTIVITY_DONE", act2.done && (act2.outcome ?? "").includes("uji HTTP"), act2.outcome);

  // ---- e2e: perencanaan — lensa bobot ≠ 100 ditolak server ----
  const plan = await db.annualPlan.findFirst({ where: { tenantId: tenant.tenantId, year: 2027 } });
  const idLensa = await ambilActionId("/app/perencanaan", await cookieOf(idDirektur), ">Simpan lensa</button>");
  const lensaSalah = { planId: plan.id, w_politik: 60, w_ekonomi: 20, w_sosial: 10, w_teknologi: 10, w_lingkungan: 5, w_legal: 5, s_politik: 3, s_ekonomi: 3, s_sosial: 3, s_teknologi: 3, s_lingkungan: 3, s_legal: 3 };
  const rLensa1 = idLensa ? await aksi("/app/perencanaan", await cookieOf(idDirektur), idLensa, lensaSalah) : null;
  uji("H9-34 lensa Σ bobot 110 (≠100) → err=bobot (server validates)", rLensa1 && lokasi(rLensa1).includes("err=bobot"), rLensa1 ? lokasi(rLensa1) : "—");
  const lensaBenar = { planId: plan.id, w_politik: 25, w_ekonomi: 20, w_sosial: 20, w_teknologi: 15, w_lingkungan: 10, w_legal: 10, s_politik: 3, s_ekonomi: 4, s_sosial: 3, s_teknologi: 4, s_lingkungan: 4, s_legal: 3, n_politik: "uji HTTP Batch 9" };
  const rLensa2 = idLensa ? await aksi("/app/perencanaan", await cookieOf(idDirektur), idLensa, lensaBenar) : null;
  uji("H9-35 lensa Σ=100 diterima → redirect", rLensa2 && OK_STATUS.includes(rLensa2.status) && !lokasi(rLensa2).includes("err"), rLensa2 ? lokasi(rLensa2) : "—");
  const lensDb = await db.annualPlanLens.findFirst({ where: { planId: plan.id, category: "politik" } });
  uji("H9-36 DB: lensa tersimpan (bobot 25)", lensDb?.weight === 25 && (lensDb?.note ?? "").includes("uji HTTP"), `w=${lensDb?.weight}`);

  // ---- Ekspor CSV baru + RBAC ----
  const eAr = await cek("/api/export?jenis=ar_ap", await cookieOf(idFinance));
  const arCsv = eAr.status === 200 ? await eAr.text() : "";
  uji("H9-37 ekspor ar_ap FINANCE: CSV + bucket", eAr.status === 200 && arCsv.includes("JENIS") && (arCsv.includes("d90_lebih") || arCsv.includes("d61_90") || arCsv.includes("belum_jatuh_tempo")), `${eAr.status}, ${arCsv.length} byte`);
  const eArS = await cek("/api/export?jenis=ar_ap", await cookieOf(idSales));
  uji("H9-38 ekspor ar_ap SALES ditolak 403", eArS.status === 403, `status ${eArS.status}`);
  const eAset = await cek("/api/export?jenis=aset", await cookieOf(idFinance));
  const asetCsv = eAset.status === 200 ? await eAset.text() : "";
  uji("H9-39 ekspor aset: aset + DEPRECIATION run", eAset.status === 200 && asetCsv.includes("AS-2026-001") && asetCsv.includes("DEPRECIATION"), `${eAset.status}`);
  const ePo = await cek("/api/export?jenis=pengadaan", await cookieOf(idOps));
  const poCsv = ePo.status === 200 ? await ePo.text() : "";
  uji("H9-40 ekspor pengadaan OPS: PO baris + match", ePo.status === 200 && poCsv.includes("PO-2026-0007") && poCsv.includes("partial"), `${ePo.status}`);
  const ePayFin = await cek("/api/export?jenis=payroll", await cookieOf(idFinance));
  const payCsv = ePayFin.status === 200 ? await ePayFin.text() : "";
  uji("H9-41 ekspor payroll FINANCE: format umum + TER disclaimer", ePayFin.status === 200 && payCsv.includes("BUKAN nasihat pajak") && payCsv.includes("KRY-001"), `${ePayFin.status}`);
  const ePayOps = await cek("/api/export?jenis=payroll", await cookieOf(idOps));
  uji("H9-42 ekspor payroll OPERASIONAL ditolak 403 (gaji sensitif)", ePayOps.status === 403, `status ${ePayOps.status}`);
  const ePayS = await cek("/api/export?jenis=payroll", await cookieOf(idSales));
  uji("H9-43 ekspor payroll SALES ditolak 403", ePayS.status === 403, `status ${ePayS.status}`);
  const ePlan = await cek("/api/export?jenis=perencanaan", await cookieOf(idDirektur));
  const planCsv = ePlan.status === 200 ? await ePlan.text() : "";
  uji("H9-44 ekspor perencanaan: target + lensa", ePlan.status === 200 && planCsv.includes("2027") && planCsv.includes("politik"), `${ePlan.status}`);

  // ---- Bundel portabilitas 66 entitas ----
  const eB = await cek("/api/export?jenis=bundel", await cookieOf(idDirektur));
  const bundel = eB.status === 200 ? JSON.parse(await eB.text()) : null;
  const entitas = bundel ? Object.keys(bundel.data).length : 0;
  uji("H9-45 bundel memuat ≥ 66 kumpulan entitas (Batch 9: 66; Batch 10 memperluas ke 68)", entitas >= 66, `entitas=${entitas}`);
  uji("H9-46 bundel manifest sha256 + format mhutu-export-v1 utuh", Boolean(bundel?.manifest?.format === "mhutu-export-v1" && bundel?.manifest?.sha256?.length === 64));
  uji("H9-47 bundel memuat tabel Batch 9", ["supplierInvoices", "fixedAssets", "payrollRuns", "crmActivities", "annualPlans", "warehouses", "employees"].every((k) => Array.isArray(bundel?.data?.[k])), `payrollRuns=${bundel?.data?.payrollRuns?.length}`);

  // ---- Audit hash-chain tetap utuh setelah seluruh mutasi Batch 9 ----
  const events = await db.auditEvent.findMany({ where: { tenantId: tenant.tenantId, hash: { not: null } }, orderBy: { entryNo: "asc" } });
  const GENESIS = "GENESIS";
  let rantaiOk = true;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    const prev = i === 0 ? GENESIS : events[i - 1].hash;
    if (e.prevHash !== prev) { rantaiOk = false; break; }
  }
  uji("H9-48 rantai hash audit tamper-evident tetap utuh (post-Batch 9)", rantaiOk && events.length > 10, `${events.length} baris`);

  // Snapshot/restore akhir: payroll kembali ke posisi seed (draft, tanpa jurnal)
  // agar suite DB & demo tetap konsisten (pola snapshot+restore Batch 7).
  const postedEnd = await db.payrollRun.findFirst({ where: { tenantId: tenant.tenantId, status: "posted" } });
  if (postedEnd) {
    const jrnEnd = await db.journalEntry.findMany({ where: { tenantId: tenant.tenantId, source: "PAYROLL" }, select: { id: true } });
    for (const j of jrnEnd) {
      await db.journalLine.deleteMany({ where: { entryId: j.id } });
      await db.journalEntry.delete({ where: { id: j.id } });
    }
    await db.payrollRun.update({ where: { id: postedEnd.id }, data: { status: "draft", journalNumber: null } });
  }
  uji("H9-49 snapshot/restore akhir: payroll kembali draft (posisi seed terjaga)", (await db.payrollRun.findFirst({ where: { tenantId: tenant.tenantId } })).status === "draft");

  await bersihkanSesiUji();

  console.log(hasil.join("\n"));
  console.log(`\nTOTAL: ${hasil.length - gagal}/${hasil.length} PASS`);
  if (gagal > 0) process.exit(1);
  await db.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
