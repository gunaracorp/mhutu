import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { rupiah, rupiahShort } from "@/lib/format";
import { proyeksiKas } from "@/lib/proyeksi";

export const metadata = { title: "Proyeksi Kas" };

export default async function ProyeksiPage() {
  const user = await requireUser("proyeksi");

  const [invoices, orders] = await Promise.all([
    db.invoice.findMany({
      where: { tenantId: user.tenantId, status: { in: ["issued", "partially_paid", "overdue"] } },
      select: { totalAmount: true, dueAt: true, status: true, receipts: { where: { verificationStatus: { not: "reversed" } }, select: { allocations: { select: { amount: true } } } } },
    }),
    db.supplierOrder.findMany({
      where: { tenantId: user.tenantId },
      select: { amount: true, rateToIdr: true, promisedAt: true, status: true },
    }),
  ]);

  // Saldo kas operasi awal = kas terekonsiliasi − komitmen pemasok terpenuhi (aproksimasi demo).
  // Produksi: saldo dari rekening koran/rekonsiliasi bank terverifikasi.
  const kasTerekonsiliasi = (await db.receipt.aggregate({ where: { tenantId: user.tenantId, verificationStatus: "reconciled" }, _sum: { amount: true } }))._sum.amount ?? 0;
  const saldoAwal = kasTerekonsiliasi;

  const { weeks, totalInflow, totalOutflow, saldoAkhir, asumsi } = proyeksiKas(
    new Date(),
    invoices.map((i) => ({ totalAmount: i.totalAmount, dueAt: i.dueAt, status: i.status, allocations: i.receipts.flatMap((r) => r.allocations.map((a) => ({ amount: a.amount, verificationStatus: "reconciled" })) ) })),
    orders,
    saldoAwal
  );

  const maxAbs = Math.max(...weeks.map((w) => Math.max(w.inflowIdr, w.outflowIdr)), 1);
  const mingguDefisit = weeks.filter((w) => w.cumulativeIdr < 0).length;

  return (
    <>
      <PageHeader
        title="Proyeksi Kas 13 Minggu"
        desc="Deterministik dari invoice & pesanan pemasok — dengan asumsi eksplisit. Alat bantu rencana, bukan janji arus kas; keputusan tetap manusia berwenang."
      />

      <div className="grid gap-5 lg:grid-cols-4">
        <Card><div className="px-5 py-4"><p className="text-[11px] font-bold uppercase text-slate-400">Saldo awal (kas terekonsiliasi)</p><p className="mt-1 text-lg font-extrabold text-pine-950">{rupiah(saldoAwal)}</p></div></Card>
        <Card><div className="px-5 py-4"><p className="text-[11px] font-bold uppercase text-slate-400">Inflow 13 minggu</p><p className="mt-1 text-lg font-extrabold text-emerald-700">{rupiahShort(totalInflow)}</p></div></Card>
        <Card><div className="px-5 py-4"><p className="text-[11px] font-bold uppercase text-slate-400">Outflow 13 minggu</p><p className="mt-1 text-lg font-extrabold text-rose-600">{rupiahShort(totalOutflow)}</p></div></Card>
        <Card><div className="px-5 py-4"><p className="text-[11px] font-bold uppercase text-slate-400">Proyeksi akhir</p><p className={`mt-1 text-lg font-extrabold ${saldoAkhir < 0 ? "text-rose-600" : "text-pine-950"}`}>{rupiah(saldoAkhir)}</p></div></Card>
      </div>

      {mingguDefisit > 0 ? (
        <div className="mt-5 rounded-xl bg-rose-50 px-5 py-4 text-sm font-semibold text-rose-800 ring-1 ring-inset ring-rose-200">
          Peringatan likuiditas: {mingguDefisit} minggu dengan proyeksi kumulatif negatif — tinjau jadwal pengeluaran pemasok atau percepat penagihan.
        </div>
      ) : null}

      <Card className="mt-5">
        <CardHeader title="Rincian mingguan" desc="Inflow = sisa invoice jatuh tempo · Outflow = pesanan pemasok aktif pada tanggal janji (kurs lock)." />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead><tr><th>Minggu</th><th>Inflow</th><th>Outflow</th><th>Net</th><th>Kumulatif</th><th className="w-40">Visual</th></tr></thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.label}>
                  <td className="whitespace-nowrap text-xs font-semibold text-pine-900">{w.label}</td>
                  <td className="text-xs text-emerald-700">{w.inflowIdr ? rupiahShort(w.inflowIdr) : "—"}</td>
                  <td className="text-xs text-rose-600">{w.outflowIdr ? rupiahShort(w.outflowIdr) : "—"}</td>
                  <td className={`text-xs font-bold ${w.netIdr < 0 ? "text-rose-600" : "text-pine-950"}`}>{w.netIdr ? rupiahShort(w.netIdr) : "—"}</td>
                  <td className={`text-xs font-bold ${w.cumulativeIdr < 0 ? "text-rose-600" : "text-slate-700"}`}>{rupiahShort(w.cumulativeIdr)}</td>
                  <td>
                    <div className="flex h-2 items-center gap-0.5">
                      <div className="h-2 rounded-l bg-emerald-400" style={{ width: `${(w.inflowIdr / maxAbs) * 60}%` }} />
                      <div className="h-2 rounded-r bg-rose-400" style={{ width: `${(w.outflowIdr / maxAbs) * 60}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="mt-5">
        <CardHeader title="Asumsi proyeksi" desc="Setiap angka proyeksi wajib menyertakan asumsinya — sesuai blueprint §5.3." />
        <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-slate-600">
          {asumsi.map((a, i) => <li key={i}>• {a}</li>)}
        </ul>
      </Card>
    </>
  );
}
