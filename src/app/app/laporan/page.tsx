import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { AKUN } from "@/lib/journal";
import { simpanJurnal } from "./actions";

export const metadata = { title: "Laporan & Jurnal" };

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("laporan");
  const { err, ok } = await searchParams;

  const [entries, lines] = await Promise.all([
    db.journalEntry.findMany({
      where: { tenantId: user.tenantId },
      include: { lines: true },
      orderBy: { id: "desc" },
      take: 25,
    }),
    db.journalLine.findMany({ where: { entry: { tenantId: user.tenantId } } }),
  ]);

  // ===== Neraca saldo (trial balance) — agregat seluruh baris jurnal terposting
  const perAkun = AKUN.map((a) => {
    const rows = lines.filter((l) => l.accountCode === a.kode);
    const debit = rows.reduce((s, l) => s + l.debit, 0);
    const credit = rows.reduce((s, l) => s + l.credit, 0);
    return { ...a, debit, credit, saldo: debit - credit };
  }).filter((a) => a.debit > 0 || a.credit > 0);

  const totD = perAkun.reduce((s, a) => s + a.debit, 0);
  const totC = perAkun.reduce((s, a) => s + a.credit, 0);
  const seimbang = totD === totC;

  const saldoAkun = (kode: string) => perAkun.find((a) => a.kode === kode)?.saldo ?? 0;
  const kas = saldoAkun("1-1000");
  const piutang = saldoAkun("1-1300");
  const pendapatan = -saldoAkun("4-4100"); // akun pendapatan bersaldo kredit
  const beban = saldoAkun("5-5100");

  const pesanErr: Record<string, string> = {
    memo: "Memo jurnal wajib diisi.",
    minimal: "Jurnal minimal berisi dua baris akun.",
    imbang: "Jurnal ditolak: total debit tidak sama dengan total kredit (guard double-entry).",
    dua_sisi: "Satu baris hanya boleh berisi debit ATAU kredit — bukan keduanya.",
    nol: "Nilai jurnal harus di atas nol.",
  };

  return (
    <>
      <PageHeader
        title="Laporan & Jurnal Double-Entry"
        desc="Setiap mutasi keuangan otomatis terposting ke jurnal: invoice → piutang/pendapatan, rekonsiliasi → kas/piutang. Koreksi hanya lewat entry pembalik — jurnal asli immutable."
        action={
          <>
            <a href="/api/export?jenis=neraca" className="btn-ghost btn-sm">Ekspor neraca (CSV)</a>
            <a href="/api/export?jenis=jurnal" className="btn-ghost btn-sm">Ekspor jurnal (CSV)</a>
          </>
        }
      />

      {ok ? <div className="mb-5"><Alert kind="success">Jurnal manual berhasil diposting — neraca saldo tetap berimbang.</Alert></div> : null}
      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Kas & bank (ledger)" value={rupiah(kas)} sub="Baris jurnal terposting" icon={<Icon name="uang" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Piutang (basis rekonsiliasi)" value={rupiah(piutang)} sub="Invoice terbit − penerimaan terekonsiliasi" icon={<Icon name="jam" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Pendapatan terposting" value={rupiah(pendapatan)} sub="Dari penerbitan invoice" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Beban operasional" value={rupiah(beban)} sub="Jurnal manual & penyesuaian" icon={<Icon name="bahaya" className="h-5 w-5" />} accent="rose" />
      </div>

      {/* Neraca saldo */}
      <Card className="mt-6">
        <CardHeader
          title="Neraca saldo"
          desc="Agregat seluruh baris jurnal terposting per akun. Kontrol integritas: total debit harus selalu sama dengan total kredit."
          action={
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${seimbang ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
              {seimbang ? "Berimbang" : "TIDAK BERIMBANG"} · {rupiah(totD)}
            </span>
          }
        />
        {perAkun.length === 0 ? (
          <EmptyState title="Belum ada jurnal" desc="Jurnal terbentuk otomatis dari penerbitan invoice dan rekonsiliasi penerimaan." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Kode</th><th>Akun</th>
                  <th className="text-right">Debit</th><th className="text-right">Kredit</th>
                  <th className="text-right">Saldo (D−K)</th>
                </tr>
              </thead>
              <tbody>
                {perAkun.map((a) => (
                  <tr key={a.kode}>
                    <td className="font-mono text-xs font-bold text-navy-700">{a.kode}</td>
                    <td className="text-sm font-semibold text-slate-700">{a.nama}</td>
                    <td className="text-right text-xs font-semibold">{a.debit ? rupiah(a.debit) : "—"}</td>
                    <td className="text-right text-xs font-semibold">{a.credit ? rupiah(a.credit) : "—"}</td>
                    <td className="text-right text-xs font-bold text-navy-900">{rupiah(a.saldo)}</td>
                  </tr>
                ))}
                <tr className="bg-navy-50/70">
                  <td colSpan={2} className="text-xs font-extrabold uppercase tracking-wide text-navy-900">Total</td>
                  <td className="text-right text-xs font-extrabold">{rupiah(totD)}</td>
                  <td className="text-right text-xs font-extrabold">{rupiah(totC)}</td>
                  <td className={`text-right text-xs font-extrabold ${seimbang ? "text-emerald-700" : "text-rose-700"}`}>{rupiah(totD - totC)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Jurnal manual */}
      <Card className="mt-6">
        <CardHeader
          title="Posting jurnal manual"
          desc="Untuk penyesuaian (beban, koreksi klasifikasi, dsb). Server menolak entry yang tidak berimbang — kewajiban double-entry dijaga di backend, bukan hanya di UI."
        />
        <div className="px-5 py-4">
          <form action={simpanJurnal} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="jrn-tanggal">Tanggal entry</label>
                <input id="jrn-tanggal" type="date" name="entryDate" defaultValue={new Date().toISOString().slice(0, 10)} className="input" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="jrn-memo">Memo</label>
                <input id="jrn-memo" name="memo" placeholder="mis. Beban sewa bus manasik Desember" className="input" />
              </div>
            </div>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="table-base">
                <thead>
                  <tr><th>Akun</th><th className="text-right">Debit (Rp)</th><th className="text-right">Kredit (Rp)</th></tr>
                </thead>
                <tbody>
                  {[1, 2, 3, 4].map((i) => (
                    <tr key={i}>
                      <td>
                        <select name={`akun${i}`} className="input" aria-label={`Akun baris ${i}`} defaultValue={i <= 2 ? (i === 1 ? "1-1000" : "4-4100") : ""}>
                          <option value="">— kosongkan —</option>
                          {AKUN.map((a) => <option key={a.kode} value={a.kode}>{a.kode} · {a.nama}</option>)}
                        </select>
                      </td>
                      <td><input name={`debit${i}`} inputMode="numeric" placeholder="0" className="input text-right" aria-label={`Debit baris ${i}`} /></td>
                      <td><input name={`credit${i}`} inputMode="numeric" placeholder="0" className="input text-right" aria-label={`Kredit baris ${i}`} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="btn-primary btn-sm">Posting jurnal</button>
            </div>
          </form>
        </div>
      </Card>

      {/* Buku jurnal */}
      <Card className="mt-6">
        <CardHeader title="Buku jurnal (25 entry terakhir)" desc="Urutan terbaru di atas. Entry REVERSAL membalik entry asli — baris asli tidak pernah diubah." />
        {entries.length === 0 ? (
          <EmptyState title="Belum ada entry jurnal" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Nomor</th><th>Tanggal</th><th>Sumber</th><th>Memo</th><th className="text-right">Nilai</th></tr>
              </thead>
              <tbody>
                {entries.map((e) => {
                  const nilai = e.lines.reduce((s, l) => s + l.debit, 0);
                  return (
                    <tr key={e.id}>
                      <td className="font-mono text-xs font-bold text-navy-900">{e.number}</td>
                      <td className="text-xs text-slate-600">{tanggal(e.entryDate)}</td>
                      <td><Badge s={e.source} /></td>
                      <td className="max-w-[340px]">
                        <p className="text-xs font-semibold text-slate-700">{e.memo}</p>
                        {e.refType ? <p className="mt-0.5 text-[10px] font-mono text-slate-400">{e.refType} · {e.refId}</p> : null}
                      </td>
                      <td className="text-right text-xs font-bold">{rupiah(nilai)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Catatan akuntansi demo: penerbitan invoice memosting <b>DR Piutang / CR Pendapatan</b>; rekonsiliasi penerimaan memosting
        <b> DR Kas / CR Piutang</b> — sehingga saldo piutang di ledger berbasis <b>terkonfirmasi-rekonsiliasi</b> dan dapat berbeda
        dengan antrean alokasi berstatus pending/eksepsi pada halaman Keuangan (receipt pending belum mengurangi piutang).
        Produksi (MySQL/Laravel) menggunakan jurnal yang sama dengan posting immutable + hash chain.
      </p>
    </>
  );
}
