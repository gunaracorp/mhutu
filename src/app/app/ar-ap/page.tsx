// Batch 9 (ADR-037) — AR/AP & Aging server-side computing.
// AR outstanding = invoice.total − Σ alokasi (receipt TIDAK reversed).
// AP outstanding = supplierInvoice.amount − paidAmount.
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, Alert, Badge } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { bucketAging, ringkasAging, type AgingRow } from "@/lib/erp9";
import { bayarPemasok, buatPenagihan } from "./actions";

export const metadata = { title: "AR / AP & Aging" };

export default async function ArApPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("ar-ap");
  const { err, ok } = await searchParams;
  const hariIni = new Date();

  // ===== AR — piutang jamaah dari invoice terbit =====
  const invoices = await db.invoice.findMany({
    where: { tenantId: user.tenantId, status: { in: ["issued", "partially_paid", "overdue"] } },
    include: {
      booking: {
        include: {
          lead: { select: { name: true } },
          pilgrims: { include: { pilgrim: { select: { fullName: true } } }, take: 1 },
        },
      },
      allocations: { include: { receipt: { select: { verificationStatus: true } } } },
    },
    orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
  });

  const arRows: (AgingRow & { id: number; number: string; total: number })[] = invoices.map((inv) => {
    const allocated = inv.allocations
      .filter((a) => a.receipt.verificationStatus !== "reversed")
      .reduce((s, a) => s + a.amount, 0);
    const outstanding = Math.max(0, inv.totalAmount - allocated);
    const jatuhtempo = inv.dueAt ?? inv.issuedAt ?? inv.createdAt;
    return {
      key: inv.number,
      id: inv.id,
      number: inv.number,
      nama: inv.booking.lead?.name ?? inv.booking.pilgrims[0]?.pilgrim.fullName ?? "—",
      jatuhTempo: jatuhtempo,
      outstanding,
      bucket: bucketAging(jatuhtempo, hariIni),
      total: inv.totalAmount,
    };
  });

  const arRingkas = ringkasAging(arRows);
  const arTotal = arRows.reduce((s, r) => s + r.outstanding, 0);
  const arTerlambat = arRows
    .filter((r) => r.bucket === "d61_90" || r.bucket === "d90_lebih")
    .reduce((s, r) => s + r.outstanding, 0);

  // ===== AP — utang pemasok =====
  const faktur = await db.supplierInvoice.findMany({
    where: { tenantId: user.tenantId, status: { in: ["terbuka", "sebagian"] } },
    include: { supplier: { select: { displayName: true } }, payments: { orderBy: { paidAt: "desc" } } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  const apRows: (AgingRow & { id: number; number: string; matchStatus: string | null })[] = faktur.map((f) => {
    const outstanding = Math.max(0, f.amount - f.paidAmount);
    const jatuhtempo = f.dueDate ?? f.invoiceDate;
    return {
      key: f.number,
      id: f.id,
      number: f.number,
      nama: f.supplier.displayName,
      jatuhTempo: jatuhtempo,
      outstanding,
      bucket: bucketAging(jatuhtempo, hariIni),
      matchStatus: f.matchStatus,
    };
  });

  const apRingkas = ringkasAging(apRows);
  const apTotal = apRows.reduce((s, r) => s + r.outstanding, 0);
  const apTerlambat = apRows
    .filter((r) => r.bucket === "d61_90" || r.bucket === "d90_lebih")
    .reduce((s, r) => s + r.outstanding, 0);

  // Aktivitas penagihan terbuka terkait invoice
  const penagihan = await db.crmActivity.findMany({
    where: { tenantId: user.tenantId, kind: "penagihan", done: false },
    orderBy: [{ dueAt: "asc" }],
    take: 10,
  });

  return (
    <>
      <PageHeader
        title="AR / AP & Aging"
        desc="Piutang jamaah dan utang pemasok dengan umur jatuh tempo deterministik — dasar keputusan penagihan dan pembayaran. Outstanding AR dihitung dari invoice nyata dikurangi alokasi penerimaan yang sah."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "melebihi_outstanding" ? "Pembayaran melebihi outstanding — ditolak server."
              : err === "status_final" ? "Faktur sudah lunas/dibatalkan — tidak dapat dibayar lagi."
              : err === "tidak_ditemukan" ? "Data tidak ditemukan pada tenant aktif (perlindungan IDOR)."
              : "Lengkapi isian terlebih dahulu."}
          </Alert>
        </div>
      ) : null}
      {ok ? (
        <div className="mb-5">
          <Alert kind="success">
            {ok === "penagihan" ? "Aktivitas penagihan dibuat — tampil di CRM Aktivitas." : `Pembayaran ${ok} tercatat + jurnal berimbang + audit.`}
          </Alert>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="AR Outstanding" value={rupiah(arTotal)} accent="navy" sub={`${arRows.length} invoice terbuka`} />
        <KpiCard label="AR > 60 hari" value={rupiah(arTerlambat)} accent="rose" sub="Prioritas penagihan" />
        <KpiCard label="AP Outstanding" value={rupiah(apTotal)} accent="navy" sub={`${apRows.length} faktur pemasok`}  />
        <KpiCard label="AP > 60 hari" value={rupiah(apTerlambat)} accent="rose" sub="Risiko denda pemasok" />
      </div>

      {/* Aging AR */}
      <Card className="mb-6">
        <CardHeader title="Aging AR — Piutang Jamaah" desc="Bucket dari tanggal jatuh tempo invoice (fallback: tanggal terbit). Deterministik & dapat diverifikasi." />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-3 lg:grid-cols-5">
          {arRingkas.map((b) => (
            <div key={b.bucket} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{b.bucket === "d1_30" ? "1–30 hari" : b.bucket === "d31_60" ? "31–60 hari" : b.bucket === "d61_90" ? "61–90 hari" : b.bucket === "d90_lebih" ? "> 90 hari" : "Belum jatuh tempo"}</p>
              <p className="mt-1 text-sm font-extrabold text-navy-950">{rupiah(b.total)}</p>
              <p className="text-[11px] text-slate-500">{b.jumlah} dokumen</p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
          <table className="table-base">
            <thead>
              <tr><th>Invoice</th><th>Jamaah</th><th>Jatuh tempo</th><th>Bucket</th><th className="text-right">Outstanding</th><th className="text-right">Penagihan</th></tr>
            </thead>
            <tbody>
              {arRows.filter((r) => r.outstanding > 0).map((r) => (
                <tr key={r.key}>
                  <td className="font-mono text-xs font-bold text-navy-950">{r.number}</td>
                  <td className="text-sm">{r.nama}</td>
                  <td className="text-xs text-slate-600">{tanggal(r.jatuhTempo)}</td>
                  <td><Badge s={r.bucket === "belum_jatuh_tempo" ? "selesai" : r.bucket === "d90_lebih" ? "ditolak" : "terbuka"} /></td>
                  <td className="text-right text-sm font-bold">{rupiah(r.outstanding)}</td>
                  <td>
                    <form action={buatPenagihan} className="flex items-center justify-end gap-1.5">
                      <input type="hidden" name="invoiceId" value={r.id} />
                      <input name="subject" className="input !w-40 !px-2 !py-1 text-xs" placeholder="Ingatkan jamaah" aria-label={`Subjek penagihan ${r.number}`} required />
                      <input name="dueAt" type="date" className="rounded-md border border-slate-200 px-1.5 py-1 text-[11px]" aria-label={`Batas penagihan ${r.number}`} />
                      <button type="submit" className="btn-ghost btn-sm">Buat</button>
                    </form>
                  </td>
                </tr>
              ))}
              {arRows.filter((r) => r.outstanding > 0).length === 0 ? (
                <tr><td colSpan={6} className="text-center text-sm text-slate-500">Tidak ada piutang terbuka — seluruh invoice teralokasi penuh.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Aging AP + bayar */}
      <Card className="mb-6">
        <CardHeader title="Aging AP — Utang Pemasok" desc="Pembayaran hanya dari faktur ter-match 3-way (PO × GR × faktur) menjaga Financial Truth — lihat modul Pengadaan." />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-3 lg:grid-cols-5">
          {apRingkas.map((b) => (
            <div key={b.bucket} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{b.bucket === "d1_30" ? "1–30 hari" : b.bucket === "d31_60" ? "31–60 hari" : b.bucket === "d61_90" ? "61–90 hari" : b.bucket === "d90_lebih" ? "> 90 hari" : "Belum jatuh tempo"}</p>
              <p className="mt-1 text-sm font-extrabold text-navy-950">{rupiah(b.total)}</p>
              <p className="text-[11px] text-slate-500">{b.jumlah} dokumen</p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
          <table className="table-base">
            <thead>
              <tr><th>Faktur</th><th>Pemasok</th><th>Match</th><th>Jatuh tempo</th><th className="text-right">Outstanding</th><th className="text-right">Bayar</th></tr>
            </thead>
            <tbody>
              {apRows.map((r) => (
                <tr key={r.key}>
                  <td className="font-mono text-xs font-bold text-navy-950">{r.number}</td>
                  <td className="text-sm">{r.nama}</td>
                  <td><Badge s={r.matchStatus === "match" ? "selesai" : r.matchStatus === "mismatch" ? "ditolak" : "terbuka"} /></td>
                  <td className="text-xs text-slate-600">{tanggal(r.jatuhTempo)}</td>
                  <td className="text-right text-sm font-bold">{rupiah(r.outstanding)}</td>
                  <td>
                    <form action={bayarPemasok} className="flex items-center justify-end gap-1.5">
                      <input type="hidden" name="invoiceId" value={r.id} />
                      <input name="amount" type="number" min={1} className="input !w-32 !px-2 !py-1 text-xs" placeholder="Rp" aria-label={`Nominal pembayaran ${r.number}`} required />
                      <select name="method" className="input !w-24 !px-1.5 !py-1 text-xs" aria-label={`Metode ${r.number}`}>
                        <option value="transfer">Transfer</option>
                        <option value="tunai">Tunai</option>
                      </select>
                      <button type="submit" className="btn-emerald btn-sm">Bayar</button>
                    </form>
                  </td>
                </tr>
              ))}
              {apRows.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-sm text-slate-500">Tidak ada utang pemasok terbuka.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Penagihan aktif */}
      {penagihan.length > 0 ? (
        <Card>
          <CardHeader title="Penagihan aktif" desc="Aktivitas follow-up terbuka — selesaikan di modul CRM Aktivitas dengan outcome wajib." />
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead><tr><th>Subjek</th><th>Deadline</th><th>Pemilik</th></tr></thead>
              <tbody>
                {penagihan.map((p) => (
                  <tr key={p.id}>
                    <td className="text-sm font-semibold">{p.subject}</td>
                    <td className="text-xs text-slate-600">{p.dueAt ? tanggal(p.dueAt) : "—"}</td>
                    <td className="text-xs text-slate-600">{p.ownerName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-037): aging memakai bucket 0/1–30/31–60/61–90/&gt;90 hari dari tanggal jatuh tempo.
        AR = total invoice − alokasi penerimaan non-reversed; AP = total faktur − pembayaran tercatat.
        Pembayaran pemasok menimbulkan jurnal DR Utang Pemasok / CR Kas &amp; Bank — seluruh jurnal tetap berimbang dan immutable.
      </p>
    </>
  );
}
