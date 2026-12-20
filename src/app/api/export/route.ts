// Ekspor CSV laporan (neraca saldo & buku jurnal) — pemisah ";" + BOM agar Excel Indonesia langsung benar.
// Batch 4.5: jenis=bundel → paket portabilitas JSON (F054) dengan manifest + checksum sha256.
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { getSession, canAccess } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

function csvCell(v: string | number): string {
  return `"${String(v).replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user) return new NextResponse("Tidak berotorisasi", { status: 401 });

  const jenisParam = req.nextUrl.searchParams.get("jenis") ?? "neraca";
  const jenis = ["jurnal", "neraca", "komisi", "pajak", "bundel", "manifest", "manifest_regulator", "rooming", "spt23", "struktur_compliance", "ar_ap", "aset", "pengadaan", "payroll", "perencanaan", "langganan", "retensi", "arsip_audit"].includes(jenisParam) ? jenisParam : "neraca";

  // Batch 5 — manifest berisi data personal: ekspor hanya DIREKTUR/OPERASIONAL;
  // jenis lain tetap memakai modul laporan.
  const isManifest = jenis === "manifest" || jenis === "manifest_regulator";
  const isRooming = jenis === "rooming"; // Batch 7 — data personal jamaah: DIREKTUR/OPERASIONAL
  const isSpt23 = jenis === "spt23";     // Batch 7 — rekap pajak: modul pajak (FIN/DIREKTUR)
  const isPayroll = jenis === "payroll"; // Batch 9 — data gaji sensitif: hanya DIREKTUR/FINANCE
  if (isPayroll && !(canAccess(user.role, "hris") && canAccess(user.role, "laporan"))) {
    return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  }
  if (jenis === "ar_ap" && !canAccess(user.role, "ar-ap")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "aset" && !canAccess(user.role, "aset")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "pengadaan" && !canAccess(user.role, "pengadaan")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "perencanaan" && !canAccess(user.role, "perencanaan")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "langganan" && !canAccess(user.role, "langganan")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "retensi" && !canAccess(user.role, "audit")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (jenis === "arsip_audit" && !canAccess(user.role, "audit")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  if (isManifest && !["DIREKTUR", "OPERASIONAL"].includes(user.role)) {
    return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  }
  if (isRooming && !["DIREKTUR", "OPERASIONAL"].includes(user.role)) {
    return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  }
  const modulWajib = isManifest ? "keberangkatan"
    : isRooming ? "rooming"
    : isSpt23 ? "pajak"
    : jenis === "ar_ap" ? "ar-ap"
    : jenis === "aset" ? "aset"
    : jenis === "pengadaan" ? "pengadaan"
    : jenis === "perencanaan" ? "perencanaan"
    : jenis === "langganan" ? "langganan"
    : jenis === "retensi" ? "audit"
    : jenis === "arsip_audit" ? "audit"
    : "laporan"; // komisi/pajak/jurnal/neraca/payroll tetap di bawah modul laporan (payroll juga dijaga ganda di atas)
  if (!canAccess(user.role, modulWajib)) return new NextResponse("Ditolak oleh RBAC", { status: 403 });

  const rows: string[][] = [];

  if (jenis === "bundel") {
    // Paket portabilitas data tenant (F054): semua tabel milik tenant + manifest checksum.
    // Tujuan: pelanggan dapat membawa data MHUTU-nya — bukan lock-in.
    const bundle: Record<string, unknown> = {};
    bundle.tenant = await db.tenant.findUnique({ where: { id: user.tenantId } });
    bundle.users = await db.user.findMany({ where: { tenantId: user.tenantId } });
    bundle.leads = await db.lead.findMany({ where: { tenantId: user.tenantId } });
    bundle.pilgrims = await db.pilgrim.findMany({ where: { tenantId: user.tenantId } });
    bundle.documents = await db.documentItem.findMany({ where: { pilgrim: { tenantId: user.tenantId } } });
    bundle.consents = await db.consent.findMany({ where: { pilgrim: { tenantId: user.tenantId } } });
    bundle.agents = await db.agent.findMany({ where: { tenantId: user.tenantId } });
    bundle.packages = await db.package.findMany({ where: { tenantId: user.tenantId } });
    bundle.departures = await db.departure.findMany({ where: { tenantId: user.tenantId } });
    bundle.readinessChecks = await db.readinessCheck.findMany({ where: { departure: { tenantId: user.tenantId } } });
    bundle.bookings = await db.booking.findMany({ where: { tenantId: user.tenantId } });
    bundle.invoices = await db.invoice.findMany({ where: { tenantId: user.tenantId } });
    bundle.receipts = await db.receipt.findMany({ where: { tenantId: user.tenantId } });
    bundle.allocations = await db.allocation.findMany({ where: { receipt: { tenantId: user.tenantId } } });
    bundle.journals = await db.journalEntry.findMany({ where: { tenantId: user.tenantId }, include: { lines: true } });
    bundle.commissions = await db.commission.findMany({ where: { tenantId: user.tenantId } });
    bundle.refunds = await db.refund.findMany({ where: { tenantId: user.tenantId } });
    bundle.policies = await db.policyItem.findMany({ where: { tenantId: user.tenantId } });
    bundle.suppliers = await db.supplier.findMany({ where: { tenantId: user.tenantId } });
    bundle.supplierOrders = await db.supplierOrder.findMany({ where: { tenantId: user.tenantId } });
    bundle.cases = await db.caseFile.findMany({ where: { tenantId: user.tenantId }, include: { updates: true } });
    bundle.auditEvents = await db.auditEvent.findMany({ where: { tenantId: user.tenantId } });
    bundle.notifications = await db.notification.findMany({ where: { tenantId: user.tenantId } });
    // Fix Batch 8 — gap portabilitas: tabel Batch 4.5–8 yang sebelumnya tidak ikut
    // dalam paket mhutu-export-v1 (F054 wajib meliputi SELURUH data tenant).
    bundle.configItems = await db.configItem.findMany({ where: { tenantId: user.tenantId } });
    bundle.onboardingTasks = await db.onboardingTask.findMany({ where: { tenantId: user.tenantId } });
    bundle.commissionTiers = await db.commissionTier.findMany({ where: { tenantId: user.tenantId } });
    bundle.policyItems = await db.policyItem.findMany({ where: { tenantId: user.tenantId } });
    bundle.inventoryItems = await db.inventoryItem.findMany({ where: { tenantId: user.tenantId } });
    bundle.stockMovements = await db.stockMovement.findMany({ where: { tenantId: user.tenantId } });
    bundle.kitRequirements = await db.kitRequirement.findMany({ where: { departure: { tenantId: user.tenantId } } });
    bundle.manifestVersions = await db.manifestVersion.findMany({ where: { departure: { tenantId: user.tenantId } } });
    bundle.bagTags = await db.bagTag.findMany({ where: { tenantId: user.tenantId } });
    bundle.bagScans = await db.bagScan.findMany({ where: { tag: { tenantId: user.tenantId } } });
    bundle.surveyResponses = await db.surveyResponse.findMany({ where: { tenantId: user.tenantId } });
    bundle.fxRates = await db.fxRate.findMany({ where: { tenantId: user.tenantId } });
    bundle.revaluationRuns = await db.revaluationRun.findMany({ where: { tenantId: user.tenantId } });
    bundle.feeSchedules = await db.feeSchedule.findMany({ where: { tenantId: user.tenantId } });
    bundle.anomalyFlags = await db.anomalyFlag.findMany({ where: { tenantId: user.tenantId } });
    bundle.broadcasts = await db.broadcastMessage.findMany({ where: { tenantId: user.tenantId } });
    bundle.sopDocuments = await db.sopDocument.findMany({ where: { tenantId: user.tenantId } });
    bundle.actionDrafts = await db.actionDraft.findMany({ where: { tenantId: user.tenantId } });
    bundle.roomAssignments = await db.roomAssignment.findMany({ where: { tenantId: user.tenantId } });
    bundle.busAssignments = await db.busAssignment.findMany({ where: { tenantId: user.tenantId } });
    bundle.commissionStructures = await db.commissionStructure.findMany({ where: { tenantId: user.tenantId } });
    bundle.commissionChangeRequests = await db.commissionChangeRequest.findMany({ where: { tenantId: user.tenantId } });
    // Batch 9 — CRM/ERP full power (ADR-037..043): seluruh tabel tenant ikut paket portabilitas.
    bundle.supplierOrderLines = await db.supplierOrderLine.findMany({ where: { order: { tenantId: user.tenantId } } });
    bundle.goodsReceipts = await db.goodsReceipt.findMany({ where: { tenantId: user.tenantId } });
    bundle.goodsReceiptLines = await db.goodsReceiptLine.findMany({ where: { goodsReceipt: { tenantId: user.tenantId } } });
    bundle.supplierInvoices = await db.supplierInvoice.findMany({ where: { tenantId: user.tenantId } });
    bundle.supplierInvoiceLines = await db.supplierInvoiceLine.findMany({ where: { invoice: { tenantId: user.tenantId } } });
    bundle.supplierPayments = await db.supplierPayment.findMany({ where: { tenantId: user.tenantId } });
    bundle.warehouses = await db.warehouse.findMany({ where: { tenantId: user.tenantId } });
    bundle.stockOpnames = await db.stockOpname.findMany({ where: { tenantId: user.tenantId } });
    bundle.stockOpnameLines = await db.stockOpnameLine.findMany({ where: { opname: { tenantId: user.tenantId } } });
    bundle.fixedAssets = await db.fixedAsset.findMany({ where: { tenantId: user.tenantId } });
    bundle.depreciationRuns = await db.depreciationRun.findMany({ where: { tenantId: user.tenantId } });
    bundle.employees = await db.employee.findMany({ where: { tenantId: user.tenantId } });
    bundle.attendanceRecords = await db.attendanceRecord.findMany({ where: { tenantId: user.tenantId } });
    bundle.leaveRequests = await db.leaveRequest.findMany({ where: { tenantId: user.tenantId } });
    bundle.jobCandidates = await db.jobCandidate.findMany({ where: { tenantId: user.tenantId } });
    bundle.payrollRuns = await db.payrollRun.findMany({ where: { tenantId: user.tenantId } });
    bundle.payrollItems = await db.payrollItem.findMany({ where: { run: { tenantId: user.tenantId } } });
    bundle.crmActivities = await db.crmActivity.findMany({ where: { tenantId: user.tenantId } });
    bundle.annualPlans = await db.annualPlan.findMany({ where: { tenantId: user.tenantId } });
    bundle.annualPlanTargets = await db.annualPlanTarget.findMany({ where: { plan: { tenantId: user.tenantId } } });
    bundle.annualPlanLenses = await db.annualPlanLens.findMany({ where: { plan: { tenantId: user.tenantId } } });
    // Batch 10 — SaaS tenant ops (ADR-044) + jejak retensi (ADR-045) ikut paket portabilitas.
    bundle.tenantSubscriptions = await db.tenantSubscription.findMany({ where: { tenantId: user.tenantId } });
    bundle.retentionRuns = await db.retentionRun.findMany({ where: { tenantId: user.tenantId } });
    // Batch 11 (ADR-047/048) — arsip audit ikut paket portabilitas (kredensial &
    // secret MFA TIDAK ikut bundel: hash sandi/kode tetap di server, bukan data tenant).
    bundle.auditArchives = await db.auditArchive.findMany({ where: { tenantId: user.tenantId } });

    const payload = JSON.stringify(
      { dataDictionary: "docs/project/09-data-dictionary.md", exportedAt: new Date().toISOString(), tenantPublicId: user.tenantId, data: bundle },
      null,
      2
    );
    const checksum = createHash("sha256").update(payload).digest("hex");
    const manifest = {
      format: "mhutu-export-v1",
      generatedAt: new Date().toISOString(),
      tenantId: user.tenantId,
      entities: Object.fromEntries(Object.entries(bundle).map(([k, v]) => [k, Array.isArray(v) ? v.length : 1])),
      sha256: checksum,
      note: "Manifest + checksum memungkinkan penerima memverifikasi kelengkapan paket. Berkas vault (paspor dll.) tidak ikut — aksesnya terkontrol terpisah.",
    };

    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "EXPORT_EXECUTED",
      subjectType: "DataBundle",
      summary: `Ekspor paket portabilitas (mhutu-export-v1) oleh ${user.role} — sha256 ${checksum.slice(0, 12)}…`,
      meta: { sha256: checksum },
    });

    return new NextResponse(JSON.stringify({ manifest, data: bundle }, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mhutu-export-${user.tenantId}-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (jenis === "manifest" || jenis === "manifest_regulator") {
    // Batch 5 — F025/F028: ekspor manifest berversi. RBAC pakai halaman keberangkatan.
    if (!canAccess(user.role, "keberangkatan")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
    const versionId = Number(req.nextUrl.searchParams.get("versionId") ?? 0);
    const mv = await db.manifestVersion.findFirst({
      where: { id: versionId, departure: { tenantId: user.tenantId } },
      include: { departure: true },
    });
    if (!mv) return new NextResponse("Versi manifest tidak ditemukan", { status: 404 });

    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "EXPORT_EXECUTED",
      subjectType: "ManifestVersion",
      subjectId: `${mv.departure.code}#v${mv.version}`,
      summary: `Ekspor ${jenis} manifest ${mv.departure.code} v${mv.version} (checksum ${mv.checksum.slice(0, 12)}…) oleh ${user.role}`,
      meta: { jenis, versionId },
    });

    if (jenis === "manifest_regulator") {
      // F028 — format umum MHUTU dengan peta kolom terdokumentasi; paspor selalu ter-mask.
      const { csvRegulator } = await import("@/lib/manifest");
      const csv = csvRegulator(JSON.parse(mv.payloadJson));
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="mhutu-manifest-regulator-${mv.departure.code}-v${mv.version}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // manifest umum: baris + konflik + checksum + metadata
    const data = JSON.parse(mv.payloadJson) as Record<string, unknown>[];
    rows.push(["Versi", "Keberangkatan", "Checksum", "Dibuat", "Oleh", "Jumlah Jamaah"]);
    rows.push([String(mv.version), mv.departure.code, mv.checksum, mv.generatedAt.toISOString(), mv.generatedBy, String(mv.pilgrimCount)]);
    rows.push([]);
    rows.push(Object.keys(data[0] ?? {}).map((k) => String(k)));
    for (const r of data) rows.push(Object.values(r).map((v) => (v == null ? "" : String(v))));
    const konflik = JSON.parse(mv.conflictsJson) as { code: string; row: number; detail: string }[];
    rows.push([]);
    rows.push(["Konflik", "Baris", "Detail"]);
    for (const c of konflik) rows.push([c.code, String(c.row), c.detail]);
  }

  if (jenis === "rooming") {
    // Batch 7 (ADR-031) — ekspor rooming & bus per keberangkatan. RBAC di atas.
    const departureId = Number(req.nextUrl.searchParams.get("departure") ?? 0);
    const dep = await db.departure.findFirst({ where: { id: departureId, tenantId: user.tenantId } });
    if (!dep) return new NextResponse("Keberangkatan tidak ditemukan", { status: 404 });
    const { ringkasRooming, csvRooming } = await import("@/lib/rooming");
    const ring = await ringkasRooming(db, user.tenantId, dep.id);
    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "EXPORT_EXECUTED",
      subjectType: "Rooming",
      subjectId: dep.code,
      summary: `Ekspor rooming ${dep.code} — ${ring.baris.length} jamaah (${ring.belumKamar} belum kamar, ${ring.belumBus} belum bus) oleh ${user.role}`,
      meta: { departureId: dep.id },
    });
    return new NextResponse(csvRooming(ring, dep.code), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mhutu-rooming-${dep.code}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (jenis === "ar_ap") {
    // Batch 9 (ADR-037) — ekspor AR/AP & aging (bucket deterministik). RBAC di atas.
    const { bucketAging } = await import("@/lib/erp9");
    const hariIni = new Date();
    rows.push(["# FORMAT UMUM MHUTU — AR/AP & Aging; outstanding AR = total − alokasi non-reversed."]);
    rows.push(["# Tenant", user.tenantName, "Tanggal", hariIni.toISOString().slice(0, 10)]);
    const invs = await db.invoice.findMany({
      where: { tenantId: user.tenantId, status: { in: ["issued", "partially_paid", "overdue"] } },
      include: { allocations: { include: { receipt: { select: { verificationStatus: true } } } } },
    });
    rows.push(["JENIS", "Dokumen", "Pihak", "Jatuh tempo", "Outstanding", "Bucket"]);
    for (const inv of invs) {
      const allocated = inv.allocations.filter((a) => a.receipt.verificationStatus !== "reversed").reduce((s, a) => s + a.amount, 0);
      const outstanding = Math.max(0, inv.totalAmount - allocated);
      if (outstanding === 0) continue;
      const jt = inv.dueAt ?? inv.issuedAt ?? inv.createdAt;
      rows.push(["AR", inv.number, "—", jt.toISOString().slice(0, 10), String(outstanding), bucketAging(jt, hariIni)]);
    }
    const fakturAp = await db.supplierInvoice.findMany({ where: { tenantId: user.tenantId, status: { in: ["terbuka", "sebagian"] } } });
    for (const f of fakturAp) {
      const outstanding = Math.max(0, f.amount - f.paidAmount);
      if (outstanding === 0) continue;
      const jt = f.dueDate ?? f.invoiceDate;
      rows.push(["AP", f.number, "—", jt.toISOString().slice(0, 10), String(outstanding), bucketAging(jt, hariIni)]);
    }
  }

  if (jenis === "aset") {
    // Batch 9 (ADR-038) — aset tetap + run penyusutan.
    const aset = await db.fixedAsset.findMany({ where: { tenantId: user.tenantId }, orderBy: { code: "asc" } });
    const runs = await db.depreciationRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { period: "asc" } });
    rows.push(["Kode", "Aset", "Kategori", "Perolehan", "Nilai", "Sisa", "Bulan", "Beban/bln", "Status"]);
    for (const a of aset) rows.push([a.code, a.name, a.category, a.acquiredAt.toISOString().slice(0, 10), String(a.costAmount), String(a.salvageAmount), String(a.usefulLifeMonths), String(a.monthlyAmount), a.status]);
    rows.push([]);
    rows.push(["Run", "Periode", "Aset", "Total", "Jurnal"]);
    for (const r of runs) rows.push(["DEPRECIATION", r.period, String(r.assetCount), String(r.totalAmount), r.journalNumber ?? ""]);
  }

  if (jenis === "pengadaan") {
    // Batch 9 (ADR-039) — PO bergaris + GR + faktur + match.
    const pos = await db.supplierOrder.findMany({ where: { tenantId: user.tenantId }, include: { lines: true, supplier: true } });
    rows.push(["PO", "Pemasok", "Baris", "Qty", "Harga", "Item gudang"]);
    for (const po of pos) for (const l of po.lines) rows.push([po.number, po.supplier.displayName, l.description, String(l.qty), String(l.unitPriceAmount), l.inventoryItemId ? "ya" : "tidak"]);
    const grs = await db.goodsReceipt.findMany({ where: { tenantId: user.tenantId }, include: { lines: true } });
    rows.push([]);
    rows.push(["GR", "Tanggal", "Baris count", "Status"]);
    for (const g of grs) rows.push([g.number, g.receivedAt.toISOString().slice(0, 10), String(g.lines.length), g.status]);
    const fakturPo = await db.supplierInvoice.findMany({ where: { tenantId: user.tenantId }, include: { supplier: true } });
    rows.push([]);
    rows.push(["Faktur", "Pemasok", "Total (IDR)", "Match", "Detail"]);
    for (const f of fakturPo) rows.push([f.number, f.supplier.displayName, String(f.amount), f.matchStatus ?? "tanpa_po", f.matchDetail ?? ""]);
  }

  if (jenis === "payroll") {
    // Batch 9 (ADR-041) — payroll dengan tarif TER diisi pengguna; FORMAT UMUM, bukan nasihat pajak.
    const runs = await db.payrollRun.findMany({ where: { tenantId: user.tenantId }, include: { items: { include: { employee: true } } }, orderBy: { period: "desc" } });
    rows.push(["# FORMAT UMUM MHUTU — BUKAN nasihat pajak; tarif TER diisi pengguna dari tabel resmi yang berlaku."]);
    rows.push(["Periode", "Karyawan", "Pokok", "Tunjangan", "Potongan", "PPh 21 (TER)", "Neto", "Status run"]);
    for (const r of runs) for (const it of r.items) rows.push([r.period, `${it.employee.employeeNo} ${it.employee.fullName}`, String(it.baseAmount), String(it.allowanceAmount), String(it.deductionAmount), String(it.pph21Amount), String(it.netAmount), r.status]);
    rows.push(["TOTAL", "", "", "", "", String(runs.reduce((s, r) => s + r.pphTotal, 0)), String(runs.reduce((s, r) => s + r.netTotal, 0)), ""]);
  }

  if (jenis === "perencanaan") {
    // Batch 9 (ADR-043) — target vs lensa PESTEL (bobot terbuka).
    const plans = await db.annualPlan.findMany({ where: { tenantId: user.tenantId }, include: { targets: true, lenses: true }, orderBy: { year: "desc" } });
    rows.push(["Tahun", "Judul", "Status"]);
    for (const p of plans) rows.push([String(p.year), p.title, p.status]);
    rows.push([]);
    rows.push(["Tahun", "Bulan", "Produk", "Target revenue", "Target jamaah"]);
    for (const p of plans) for (const t of p.targets) rows.push([String(p.year), String(t.month), t.productType, String(t.revenueTargetAmount), String(t.pilgrimTargetQty)]);
    rows.push([]);
    rows.push(["Tahun", "Lensa", "Bobot", "Skor", "Catatan"]);
    for (const p of plans) for (const l of p.lenses) rows.push([String(p.year), l.category, String(l.weight), String(l.score), l.note ?? ""]);
  }

  if (jenis === "langganan") {
    // Batch 10 (ADR-044) — riwayat langganan berversi + katalog paket.
    const subs = await db.tenantSubscription.findMany({ where: { tenantId: user.tenantId }, include: { plan: true }, orderBy: { startedAt: "desc" } });
    const plans = await db.subscriptionPlan.findMany({ orderBy: { monthlyPriceAmount: "asc" } });
    rows.push(["Katalog paket", "Harga/bulan (IDR)", "Maks pengguna", "Maks booking/bulan", "Maks storage (MB)", "Aktif"]);
    for (const p of plans) rows.push([p.name, String(p.monthlyPriceAmount), String(p.maxUsers), String(p.maxBookingsPerMonth), String(p.maxStorageMb), p.isActive ? "ya" : "tidak"]);
    rows.push([]);
    rows.push(["Paket", "Status", "Mulai", "Masa berlaku", "Ditutup", "Diubah oleh", "Peran", "Catatan"]);
    for (const s of subs) rows.push([`${s.plan.name} (${s.planCode})`, s.status, s.startedAt.toISOString(), s.periodEndAt.toISOString(), s.endedAt ? s.endedAt.toISOString() : "", s.changedByName, s.changedByRole, s.note ?? ""]);
  }

  if (jenis === "retensi") {
    // Batch 10 (ADR-045) — jejak eksekusi purge retensi (append-only).
    const runs = await db.retentionRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { ranAt: "desc" } });
    rows.push(["Waktu eksekusi", "Mode", "Outbox dihapus", "OTP dihapus", "Notifikasi dihapus", "Jendela efektif", "Aktor"]);
    for (const r of runs) rows.push([r.ranAt.toISOString(), r.mode + (r.dryRun ? " (dry-run)" : ""), String(r.outboxDeleted), String(r.otpDeleted), String(r.notificationDeleted), r.retentionNote, r.actorName]);
  }

  if (jenis === "arsip_audit") {
    // Batch 11 (ADR-048) — daftar arsip audit: rentang rantai + sha256 payload + jangkar.
    const arsipRows = await db.auditArchive.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" } });
    rows.push(["Label", "EntryNo awal", "EntryNo akhir", "Jumlah event", "Jangkar hash akhir", "sha256 payload", "Dibuat", "Oleh"]);
    for (const a of arsipRows) rows.push([a.label, String(a.firstEntryNo), String(a.lastEntryNo), String(a.eventCount), a.lastHash, a.payloadSha256, a.createdAt.toISOString(), a.createdBy]);
  }

  if (jenis === "spt23") {
    // Batch 7 (ADR-032) — rekap SPT Masa PPh 23, FORMAT UMUM (bukan format resmi DJP).
    const tahun = Number(req.nextUrl.searchParams.get("tahun") ?? new Date().getFullYear());
    const { rekapSpt23 } = await import("@/lib/komisi");
    const spt = await rekapSpt23(db, user.tenantId, Number.isInteger(tahun) ? tahun : new Date().getFullYear());
    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "EXPORT_EXECUTED",
      subjectType: "SptRekap",
      subjectId: String(tahun),
      summary: `Ekspor rekap SPT Masa PPh 23 ${tahun} (format umum) — ${spt.length} baris oleh ${user.role}`,
      meta: { tahun },
    });
    rows.push(["# FORMAT UMUM MHUTU — BUKAN format resmi DJP; sesuaikan dengan e-SPT sebelum pelaporan."]);
    rows.push(["# Tahun", String(tahun), "Tenant", user.tenantName]);
    rows.push(["Masa Pajak", "Kode Agen", "Nama Agen", "NPWP/NIK", "Jumlah Bukti Potong", "Bruto (Rp)", "PPh 23 Dipotong (Rp)"]);
    for (const r of spt) {
      rows.push([r.masa, r.agentCode, r.agentName, r.npwp ?? "belum diisi", String(r.buktiCount), String(r.bruto), String(r.pph)]);
    }
    rows.push(["TOTAL", "", "", "", String(spt.reduce((s, r) => s + r.buktiCount, 0)), String(spt.reduce((s, r) => s + r.bruto, 0)), String(spt.reduce((s, r) => s + r.pph, 0))]);
  } else if (jenis === "struktur_compliance") {
    // Batch 8 (ADR-034) — laporan kepatuhan MLM deterministik; RBAC: modul struktur (DIR/FIN).
    if (!canAccess(user.role, "struktur")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
    const { laporanKepatuhanStruktur, csvKepatuhanStruktur } = await import("@/lib/struktur-approval");
    const laporan = await laporanKepatuhanStruktur(db, user.tenantId);
    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "EXPORT_EXECUTED",
      subjectType: "StrukturCompliance",
      summary: `Ekspor laporan kepatuhan struktur — ${laporan.temuan.length} temuan oleh ${user.role}`,
      meta: { temuan: laporan.temuan.length },
    });
    return new NextResponse(csvKepatuhanStruktur(laporan), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="mhutu-struktur-compliance-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } else if (jenis === "pajak") {
    // Ekspor bukti potong PPh 23 (Batch 4, ADR-012) — RBAC: modul pajak
    if (!canAccess(user.role, "pajak")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
    const { pajakKomisi } = await import("@/lib/komisi");
    const komisi = await db.commission.findMany({
      where: { tenantId: user.tenantId, status: "paid" },
      include: { agent: true, booking: true },
      orderBy: { paidAt: "asc" },
    });
    rows.push(["Bukti Potong", "Tanggal Bayar", "Agen", "Kode Agen", "Booking", "Komisi Bruto", "Tarif (bps)", "PPh 23 Dipotong", "Netto Dibayar", "Ref Payout", "Jurnal"]);
    for (const k of komisi) {
      const pajak = pajakKomisi(k.amount, k.agent.taxBps);
      rows.push([
        k.number,
        k.paidAt ? k.paidAt.toISOString().slice(0, 10) : "",
        k.agent.displayName,
        k.agent.code,
        k.booking.code,
        String(k.amount),
        String(k.agent.taxBps),
        String(pajak),
        String(k.amount - pajak),
        k.payoutRef ?? "",
        k.journalRef ?? "",
      ]);
    }
    const totBruto = komisi.reduce((s, k) => s + k.amount, 0);
    const totPajak = komisi.reduce((s, k) => s + pajakKomisi(k.amount, k.agent.taxBps), 0);
    rows.push(["", "", "", "", "TOTAL", String(totBruto), "", String(totPajak), String(totBruto - totPajak), "", ""]);
  } else if (jenis === "komisi") {
    // Ekspor komisi (Batch 3) — RBAC: peran dengan akses modul komisi atau laporan
    const boleh = canAccess(user.role, "komisi") || canAccess(user.role, "laporan");
    if (!boleh) return new NextResponse("Ditolak oleh RBAC", { status: 403 });
    const komisi = await db.commission.findMany({
      where: { tenantId: user.tenantId },
      include: { agent: true, booking: true, receipt: true },
      orderBy: { id: "asc" },
    });
    rows.push(["Nomor", "Tanggal Akrual", "Agen", "Kode Agen", "Booking", "Receipt", "Basis", "Rate (bps)", "Komisi", "Status", "Dibayar", "Ref Payout", "Jurnal"]);
    for (const k of komisi) {
      rows.push([
        k.number,
        k.accrualAt.toISOString().slice(0, 10),
        k.agent.displayName,
        k.agent.code,
        k.booking.code,
        k.receipt?.number ?? "",
        String(k.basisAmount),
        String(k.rateBps),
        String(k.amount),
        k.status,
        k.paidAt ? k.paidAt.toISOString().slice(0, 10) : "",
        k.payoutRef ?? "",
        k.journalRef ?? "",
      ]);
    }
    const tot = komisi.filter((k) => k.status !== "cancelled").reduce((s, k) => s + k.amount, 0);
    rows.push(["", "", "", "", "", "", "TOTAL KOMISI AKTIF", "", String(tot), "", "", "", ""]);
  } else if (jenis === "jurnal") {
    const entries = await db.journalEntry.findMany({
      where: { tenantId: user.tenantId },
      include: { lines: true },
      orderBy: [{ id: "asc" }],
    });
    rows.push(["Nomor", "Tanggal", "Sumber", "Referensi", "Memo", "Kode Akun", "Nama Akun", "Debit", "Kredit"]);
    for (const e of entries) {
      for (const l of e.lines) {
        rows.push([
          e.number,
          e.entryDate.toISOString().slice(0, 10),
          e.source,
          `${e.refType ?? ""} ${e.refId ?? ""}`.trim(),
          e.memo,
          l.accountCode,
          l.accountName,
          String(l.debit),
          String(l.credit),
        ]);
      }
    }
  } else {
    const lines = await db.journalLine.findMany({ where: { entry: { tenantId: user.tenantId } } });
    const map = new Map<string, { nama: string; d: number; k: number }>();
    for (const l of lines) {
      const cur = map.get(l.accountCode) ?? { nama: l.accountName, d: 0, k: 0 };
      cur.d += l.debit;
      cur.k += l.credit;
      map.set(l.accountCode, cur);
    }
    rows.push(["Kode Akun", "Nama Akun", "Total Debit", "Total Kredit", "Saldo (D-K)"]);
    let td = 0;
    let tk = 0;
    for (const [kode, v] of [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      td += v.d;
      tk += v.k;
      rows.push([kode, v.nama, String(v.d), String(v.k), String(v.d - v.k)]);
    }
    rows.push(["", "TOTAL", String(td), String(tk), String(td - tk)]);
  }

  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mhutu-${jenis}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
