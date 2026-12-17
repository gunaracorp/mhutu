// Ekspor CSV laporan (neraca saldo & buku jurnal) — pemisah ";" + BOM agar Excel Indonesia langsung benar.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, canAccess } from "@/lib/auth";

function csvCell(v: string | number): string {
  return `"${String(v).replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const user = await getSession();
  if (!user) return new NextResponse("Tidak berotorisasi", { status: 401 });
  if (!canAccess(user.role, "laporan")) return new NextResponse("Ditolak oleh RBAC", { status: 403 });

  const jenisParam = req.nextUrl.searchParams.get("jenis") ?? "neraca";
  const jenis = ["jurnal", "neraca", "komisi", "pajak"].includes(jenisParam) ? jenisParam : "neraca";
  const rows: string[][] = [];

  if (jenis === "pajak") {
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
