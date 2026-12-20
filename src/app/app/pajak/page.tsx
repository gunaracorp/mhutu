import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon, LinkButton } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { pajakKomisi, rekapSpt23 } from "@/lib/komisi";

export const metadata = { title: "Pajak (PPh 23)" };

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Laporan pajak (Batch 4, ADR-012): bukti potong PPh 23 atas payout komisi agen.
// PPh 23 dipotong saat payout (jurnal DR Utang Komisi / CR Kas netto / CR Utang Pajak PPh 23).
export default async function PajakPage() {
  const user = await requireUser("pajak");
  const tahun = new Date().getFullYear();

  const komisi = await db.commission.findMany({
    where: { tenantId: user.tenantId, status: "paid", paidAt: { gte: new Date(`${tahun}-01-01T00:00:00`) } },
    include: { agent: true, booking: true },
    orderBy: { paidAt: "asc" },
  });

  const bukti = komisi.map((k) => {
    const pajak = pajakKomisi(k.amount, k.agent.taxBps);
    return { ...k, pajak, netto: k.amount - pajak };
  });

  const totalBruto = bukti.reduce((s, k) => s + k.amount, 0);
  const totalPajak = bukti.reduce((s, k) => s + k.pajak, 0);
  const totalNetto = bukti.reduce((s, k) => s + k.netto, 0);

  // Batch 7 — rekap SPT Masa PPh 23 (format umum, ADR-032): per masa per agen.
  const spt = await rekapSpt23(db, user.tenantId, tahun);

  const perBulan = new Map<number, { bruto: number; pajak: number }>();
  for (const k of bukti) {
    const b = (k.paidAt ?? new Date()).getMonth();
    const cur = perBulan.get(b) ?? { bruto: 0, pajak: 0 };
    cur.bruto += k.amount;
    cur.pajak += k.pajak;
    perBulan.set(b, cur);
  }

  return (
    <>
      <PageHeader
        title="Pajak — Bukti Potong PPh 23"
        desc="Rekap potongan PPh 23 atas komisi agen yang dibayar (jasa pialang). Pajak masuk akun utang 2-2300 saat payout dan disetor ke kas negara oleh tenant."
        action={<LinkButton href="/api/export?jenis=pajak" variant="ghost">Ekspor CSV</LinkButton>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={`Bukti potong ${tahun}`} value={bukti.length} sub="Komisi berstatus dibayar" icon={<Icon name="pajak" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Komisi bruto" value={rupiah(totalBruto)} sub="Dasar pemotongan pajak" icon={<Icon name="komisi" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="PPh 23 dipotong" value={rupiah(totalPajak)} sub="Kewajiban setor ke kas negara" icon={<Icon name="uang" className="h-5 w-5" />} accent="rose" />
        <KpiCard label="Netto dibayarkan" value={rupiah(totalNetto)} sub="Diterima agen setelah pajak" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
      </div>

      <Card className="mt-6">
        <CardHeader title={`Rekap bulanan ${tahun}`} desc="Total potongan PPh 23 per bulan payout — dasar penyusunan SPT Masa PPh 23 (demo: belum termasuk format SPT resmi)." />
        {perBulan.size === 0 ? (
          <EmptyState title={`Belum ada payout komisi pada ${tahun}`} desc="Bukti potong lahir otomatis setiap komisi dibayar di halaman Komisi Agen." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Masa pajak</th><th className="text-right">Komisi bruto</th><th className="text-right">PPh 23 dipotong</th><th className="text-right">Netto dibayar</th>
                </tr>
              </thead>
              <tbody>
                {[...perBulan.entries()].sort((a, b) => a[0] - b[0]).map(([b, v]) => (
                  <tr key={b}>
                    <td className="text-xs font-bold text-pine-900">{BULAN[b]} {tahun}</td>
                    <td className="text-right text-xs">{rupiah(v.bruto)}</td>
                    <td className="text-right text-xs font-bold text-rose-700">{rupiah(v.pajak)}</td>
                    <td className="text-right text-xs font-semibold text-emerald-700">{rupiah(v.bruto - v.pajak)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200">
                  <td className="py-2 text-xs font-extrabold">TOTAL</td>
                  <td className="py-2 text-right text-xs font-extrabold">{rupiah(totalBruto)}</td>
                  <td className="py-2 text-right text-xs font-extrabold text-rose-700">{rupiah(totalPajak)}</td>
                  <td className="py-2 text-right text-xs font-extrabold">{rupiah(totalNetto)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title={`Rekap SPT Masa PPh 23 ${tahun} — format umum MHUTU`}
          desc="Per masa (bulan payout) per agen: jumlah bukti potong, bruto, dan PPh 23. BUKAN format resmi DJP — sesuaikan dengan e-SPT sebelum pelaporan."
          action={
            <div className="flex gap-2">
              <LinkButton href="/app/pajak/spt23/cetak" variant="gold">Cetak masa berjalan</LinkButton>
              <LinkButton href="/api/export?jenis=spt23" variant="ghost">Ekspor CSV</LinkButton>
            </div>
          } />
        {spt.length === 0 ? (
          <EmptyState title="Belum ada payout komisi" desc="Rekap lahir otomatis setiap payout komisi tercatat (status paid)." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Masa</th><th>Agen</th><th>NPWP/NIK</th><th className="text-right">Bukti potong</th><th className="text-right">Bruto</th><th className="text-right">PPh 23</th>
                </tr>
              </thead>
              <tbody>
                {spt.map((r) => (
                  <tr key={`${r.masa}|${r.agentCode}`}>
                    <td className="font-mono text-xs font-bold">{r.masa}</td>
                    <td className="text-xs">{r.agentName} <span className="font-mono text-[11px] text-slate-400">{r.agentCode}</span></td>
                    <td className="font-mono text-xs">{r.npwp ?? <span className="text-amber-700 font-semibold">belum diisi</span>}</td>
                    <td className="text-right text-xs">{r.buktiCount}</td>
                    <td className="text-right text-xs font-semibold">{rupiah(r.bruto)}</td>
                    <td className="text-right text-xs font-bold text-rose-700">{rupiah(r.pph)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-extrabold">
                  <td colSpan={3} className="py-2 text-xs">TOTAL {tahun}</td>
                  <td className="py-2 text-right text-xs">{spt.reduce((s, r) => s + r.buktiCount, 0)}</td>
                  <td className="py-2 text-right text-xs">{rupiah(spt.reduce((s, r) => s + r.bruto, 0))}</td>
                  <td className="py-2 text-right text-xs text-rose-700">{rupiah(spt.reduce((s, r) => s + r.pph, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Daftar bukti potong" desc="Satu baris per payout komisi — nomor mengikuti nomor komisi (KMS)." />
        {bukti.length === 0 ? (
          <EmptyState title="Belum ada bukti potong" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Bukti</th><th>Agen</th><th>Booking</th><th>Dibayar</th><th className="text-right">Bruto</th><th className="text-right">Tarif</th><th className="text-right">PPh 23</th><th className="text-right">Netto</th>
                </tr>
              </thead>
              <tbody>
                {bukti.map((k) => (
                  <tr key={k.id}>
                    <td>
                      <p className="font-mono text-xs font-bold text-pine-900">{k.number}</p>
                      <p className="text-[10px] text-slate-400">jurnal {k.journalRef ?? "—"}</p>
                    </td>
                    <td>
                      <p className="text-xs font-bold text-pine-900">{k.agent.displayName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{k.agent.code}</p>
                    </td>
                    <td className="font-mono text-xs">{k.booking.code}</td>
                    <td className="text-xs text-slate-600">{tanggal(k.paidAt)}</td>
                    <td className="text-right text-xs font-semibold">{rupiah(k.amount)}</td>
                    <td className="text-right text-xs">{(k.agent.taxBps / 100).toLocaleString("id-ID")}%</td>
                    <td className="text-right text-xs font-bold text-rose-700">{rupiah(k.pajak)}</td>
                    <td className="text-right text-xs font-bold text-emerald-700">{rupiah(k.netto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Catatan demo: tarif PPh 23 per agen dikonfigurasi pada data agen (bps; default 200 = 2% atas bruto komisi).
        Penyetoran &amp; SPT Masa resmi tetap menjadi tanggung jawab pajak tenant — MHUTU menyediakan bukti potong &amp;
        rekap yang dapat diaudit (jurnal 2-2300). Untuk kewajiban final/ lainnya, konsultasikan dengan konsultan pajak.
      </p>
    </>
  );
}
