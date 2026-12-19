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
  const jenis = ["jurnal", "neraca", "komisi", "pajak", "bundel", "manifest", "manifest_regulator", "rooming", "spt23", "struktur_compliance"].includes(jenisParam) ? jenisParam : "neraca";

  // Batch 5 — manifest berisi data personal: ekspor hanya DIREKTUR/OPERASIONAL;
  // jenis lain tetap memakai modul laporan.
  const isManifest = jenis === "manifest" || jenis === "manifest_regulator";
  const isRooming = jenis === "rooming"; // Batch 7 — data personal jamaah: DIREKTUR/OPERASIONAL
  const isSpt23 = jenis === "spt23";     // Batch 7 — rekap pajak: modul pajak (FIN/DIREKTUR)
  if (isManifest && !["DIREKTUR", "OPERASIONAL"].includes(user.role)) {
    return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  }
  if (isRooming && !["DIREKTUR", "OPERASIONAL"].includes(user.role)) {
    return new NextResponse("Ditolak oleh RBAC", { status: 403 });
  }
  const modulWajib = isManifest ? "keberangkatan" : isRooming ? "rooming" : isSpt23 ? "pajak" : "laporan";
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
