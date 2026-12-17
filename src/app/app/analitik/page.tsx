import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon, ProgressBar } from "@/components/ui";
import { rupiah, rupiahShort, tanggal } from "@/lib/format";

export const metadata = { title: "Analitik" };

const BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Analitik (Batch 4, fondasi P20) — agregat murni dari data domain yang sudah ada:
// penerimaan terekonsiliasi, funnel leads, okupansi keberangkatan, performa agen.
// Tidak ada prediksi AI pada tahap ini — hanya deskriptif & dapat diaudit.
export default async function AnalitikPage() {
  const user = await requireUser("analitik");
  const tenantId = user.tenantId;
  const tahun = new Date().getFullYear();
  const awalTahun = new Date(`${tahun}-01-01T00:00:00`);

  const [receipts, leads, departures, commissions, agents] = await Promise.all([
    db.receipt.findMany({ where: { tenantId, verificationStatus: "reconciled" }, select: { amount: true, receivedAt: true } }),
    db.lead.findMany({ where: { tenantId }, select: { status: true, source: true, createdAt: true } }),
    db.departure.findMany({ where: { tenantId }, include: { package: true }, orderBy: { departureDate: "asc" } }),
    db.commission.findMany({ where: { tenantId, status: { in: ["accrued", "paid"] } }, include: { agent: true } }),
    db.agent.findMany({ where: { tenantId, status: "aktif" }, include: { tiers: true } }),
  ]);

  // Penerimaan terekonsiliasi 6 bulan terakhir
  const kini = new Date();
  const bulanKeys: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(kini.getFullYear(), kini.getMonth() - i, 1);
    bulanKeys.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: `${BULAN_SINGKAT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}` });
  }
  const perBulan = bulanKeys.map(({ key, label }) => ({
    label,
    total: receipts.filter((r) => `${r.receivedAt.getFullYear()}-${r.receivedAt.getMonth()}` === key).reduce((s, r) => s + r.amount, 0),
  }));
  const maxBulan = Math.max(...perBulan.map((b) => b.total), 1);

  // Revenue YTD
  const revenueYtd = receipts.filter((r) => r.receivedAt >= awalTahun).reduce((s, r) => s + r.amount, 0);

  // Funnel leads
  const funnel = [
    { label: "Lead baru masuk", n: leads.length },
    { label: "Dihubungi", n: leads.filter((l) => ["dihubungi", "kualifikasi", "konversi"].includes(l.status)).length },
    { label: "Kualifikasi", n: leads.filter((l) => ["kualifikasi", "konversi"].includes(l.status)).length },
    { label: "Konversi (jadi jamaah)", n: leads.filter((l) => l.status === "konversi").length },
  ];
  const konversi = funnel[0].n ? Math.round((funnel[3].n / funnel[0].n) * 100) : 0;

  // Okupansi keberangkatan aktif
  const depsAktif = departures.filter((d) => ["open", "closed"].includes(d.status)).slice(0, 8);
  const totalKursi = departures.reduce((s, d) => s + d.capacity, 0);
  const totalIsi = departures.reduce((s, d) => s + d.reserved, 0);
  const okupansi = totalKursi ? Math.round((totalIsi / totalKursi) * 100) : 0;

  // Komisi ratio & top agen
  const bebanKomisi = commissions.reduce((s, k) => s + k.amount, 0);
  const rasioKomisi = revenueYtd ? Math.round((bebanKomisi / revenueYtd) * 1000) / 10 : 0;
  const perAgen = agents
    .map((a) => ({
      nama: a.displayName,
      kode: a.code,
      kum: commissions.filter((k) => k.agentId === a.id && k.accrualAt >= awalTahun).reduce((s, k) => s + k.basisAmount, 0),
      target: a.annualTargetAmount,
    }))
    .sort((a, b) => b.kum - a.kum)
    .slice(0, 5);
  const maxAgen = Math.max(...perAgen.map((a) => a.kum), 1);

  // Sumber lead
  const perSource = new Map<string, number>();
  for (const l of leads) perSource.set(l.source, (perSource.get(l.source) ?? 0) + 1);
  const sources = [...perSource.entries()].sort((a, b) => b[1] - a[1]);
  const maxSource = Math.max(...sources.map((s) => s[1]), 1);

  return (
    <>
      <PageHeader
        title="Analitik"
        desc="Fondasi P20 — agregat deskriptif dari data domain yang sama dengan jurnal/audit (sumber kebenaran tunggal). Tanpa prediksi AI pada tahap ini."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={`Penerimaan terekonsiliasi ${tahun}`} value={rupiahShort(revenueYtd)} sub={`${receipts.length} receipt terekonsiliasi`} icon={<Icon name="uang" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Konversi lead" value={`${konversi}%`} sub={`${funnel[3].n} konversi dari ${funnel[0].n} lead`} icon={<Icon name="leads" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Okupansi keberangkatan" value={`${okupansi}%`} sub={`${totalIsi}/${totalKursi} kursi terisi (semua batch)`} icon={<Icon name="kalender" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Rasio beban komisi" value={`${rasioKomisi}%`} sub={`Beban komisi ${rupiahShort(bebanKomisi)} vs revenue YTD`} icon={<Icon name="komisi" className="h-5 w-5" />} accent="rose" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Tren penerimaan */}
        <Card>
          <CardHeader title="Penerimaan terekonsiliasi — 6 bulan terakhir" desc="Dari receipt berstatus reconciled (kas masuk terverifikasi)." />
          <div className="px-5 py-4">
            <div className="flex h-44 items-end gap-3">
              {perBulan.map((b) => (
                <div key={b.label} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500">{b.total > 0 ? rupiahShort(b.total) : "—"}</span>
                  <div className="flex w-full items-end justify-center">
                    <div
                      className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-navy-700 to-navy-500"
                      style={{ height: `${Math.max(4, Math.round((b.total / maxBulan) * 120))}px` }}
                      title={`${b.label}: ${rupiah(b.total)}`}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400">{b.label}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Funnel leads */}
        <Card>
          <CardHeader title="Funnel CRM — lead menjadi jamaah" desc="Status lead saat ini (state machine CRM)." />
          <div className="space-y-3 px-5 py-4">
            {funnel.map((f, i) => (
              <div key={f.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">{f.label}</span>
                  <span className="font-bold text-navy-900">{f.n}</span>
                </div>
                <div className="mt-1">
                  <ProgressBar value={f.n} max={Math.max(funnel[0].n, 1)} tone={["bg-sky-500", "bg-indigo-500", "bg-violet-500", "bg-emerald-500"][i]} />
                </div>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-slate-400">Tingkat konversi keseluruhan: {konversi}% dari seluruh lead masuk.</p>
          </div>
        </Card>

        {/* Okupansi */}
        <Card>
          <CardHeader title="Okupansi per keberangkatan aktif" desc="Kursi ter-reserve dibanding kapasitas (anti-oversell aktif)." />
          <div className="space-y-3 px-5 py-4">
            {depsAktif.length === 0 ? (
              <EmptyState title="Tidak ada keberangkatan aktif" />
            ) : (
              depsAktif.map((d) => (
                <div key={d.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">{d.code} · {d.package.name}</span>
                    <span className="font-bold text-navy-900">{d.reserved}/{d.capacity} · {tanggal(d.departureDate)}</span>
                  </div>
                  <div className="mt-1">
                    <ProgressBar value={d.reserved} max={d.capacity} tone={d.reserved >= d.capacity ? "bg-emerald-500" : d.reserved / Math.max(d.capacity, 1) > 0.7 ? "bg-gold-500" : "bg-navy-500"} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Top agen + sumber lead */}
        <Card>
          <CardHeader title="Top agen (kumulatif terekonsiliasi YTD)" desc="Basis komisi aktif per agen tahun berjalan — progress vs target tahunan." />
          <div className="space-y-3 px-5 py-4">
            {perAgen.map((a) => (
              <div key={a.kode}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">{a.nama}</span>
                  <span className="font-bold text-navy-900">{rupiahShort(a.kum)}{a.target ? ` / ${rupiahShort(a.target)}` : ""}</span>
                </div>
                <div className="mt-1">
                  <ProgressBar value={a.kum} max={a.target > 0 ? Math.max(a.target, a.kum) : maxAgen} tone={a.target > 0 && a.kum >= a.target ? "bg-emerald-500" : "bg-violet-500"} />
                </div>
              </div>
            ))}
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-bold text-navy-900">Sumber lead</p>
              <div className="space-y-2">
                {sources.slice(0, 5).map(([s, n]) => (
                  <div key={s}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">{s}</span>
                      <span className="font-bold text-slate-700">{n}</span>
                    </div>
                    <div className="mt-1"><ProgressBar value={n} max={maxSource} tone="bg-sky-400" /></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Batasan demo: angka diambil langsung dari tabel domain (receipt, lead, departure, commission) — tidak ada angka
        ganda atau estimasi. Analitik prediktif/AI ( forecasting permintaan, scoring lead) sengaja ditunda sampai data
        pilot riil tersedia (P20), sesuai prinsip AI safety blueprint.
      </p>
    </>
  );
}
