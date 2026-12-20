import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon, ProgressBar } from "@/components/ui";
import { rupiah, rupiahShort, tanggal } from "@/lib/format";
import { dekomposisiVarians, skorKesehatan } from "@/lib/skor";
import { hitungSla } from "@/lib/pemasok";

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

  const [receipts, leads, departures, commissions, agents, bookingPilgrims, bookings, journalLines, hardBlocked, complianceItems, licenses, supplierOrders] = await Promise.all([
    db.receipt.findMany({ where: { tenantId, verificationStatus: "reconciled" }, select: { amount: true, receivedAt: true } }),
    db.lead.findMany({ where: { tenantId }, select: { status: true, source: true, createdAt: true } }),
    db.departure.findMany({ where: { tenantId }, include: { package: true }, orderBy: { departureDate: "asc" } }),
    db.commission.findMany({ where: { tenantId, status: { in: ["accrued", "paid"] } }, include: { agent: true } }),
    db.agent.findMany({ where: { tenantId, status: "aktif" }, include: { tiers: true } }),
    // F033 — repeat purchase: baris BookingPilgrim pada booking terkonfirmasi/selesai
    db.bookingPilgrim.findMany({
      where: { booking: { tenantId, status: { in: ["confirmed", "completed"] } } },
      select: { pilgrimId: true, pilgrim: { select: { fullName: true } } },
    }),
    db.booking.findMany({ where: { tenantId, status: { in: ["confirmed", "completed"] } }, select: { netAmount: true, confirmedAt: true, createdAt: true } }),
    db.journalLine.findMany({ where: { entry: { tenantId } }, select: { debit: true, credit: true } }),
    // F035 — keberangkatan aktif dengan hard gate blocked
    db.readinessCheck.findMany({
      where: { isHardBlocker: true, status: "blocked", departure: { tenantId, status: { in: ["draft", "open", "closed"] } } },
      select: { departureId: true },
    }),
    db.complianceItem.findMany({ where: { tenantId, status: "terbuka" }, select: { dueDate: true } }),
    db.license.findMany({ where: { tenantId }, select: { expiresAt: true } }),
    db.supplierOrder.findMany({ where: { tenantId }, select: { supplierId: true, status: true, promisedAt: true, fulfilledAt: true, amount: true, rateToIdr: true } }),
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

  // ===== Batch 5 — F033: repeat purchase =====
  const perPilgrimCount = new Map<number, { nama: string; n: number }>();
  for (const bp of bookingPilgrims) {
    const cur = perPilgrimCount.get(bp.pilgrimId) ?? { nama: bp.pilgrim.fullName, n: 0 };
    cur.n += 1;
    perPilgrimCount.set(bp.pilgrimId, cur);
  }
  const repeatPilgrims = [...perPilgrimCount.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
  const repeatRate = perPilgrimCount.size ? Math.round((repeatPilgrims.length / perPilgrimCount.size) * 100) : 0;

  // ===== Batch 5 — F034: dekomposisi varians (bulan berjalan vs bulan lalu) =====
  const bulanIniKey = `${kini.getFullYear()}-${kini.getMonth()}`;
  const bulanLalu = new Date(kini.getFullYear(), kini.getMonth() - 1, 1);
  const bulanLaluKey = `${bulanLalu.getFullYear()}-${bulanLalu.getMonth()}`;
  const bkOf = (b: { confirmedAt: Date | null; createdAt: Date }) => b.confirmedAt ?? b.createdAt;
  const baseRows = bookings.filter((b) => `${bkOf(b).getFullYear()}-${bkOf(b).getMonth()}` === bulanLaluKey);
  const actualRows = bookings.filter((b) => `${bkOf(b).getFullYear()}-${bkOf(b).getMonth()}` === bulanIniKey);
  const baseAgg = { volume: baseRows.length, hargaRata: baseRows.length ? Math.round(baseRows.reduce((s, b) => s + b.netAmount, 0) / baseRows.length) : 0 };
  const actualAgg = { volume: actualRows.length, hargaRata: actualRows.length ? Math.round(actualRows.reduce((s, b) => s + b.netAmount, 0) / actualRows.length) : 0 };
  const varians = dekomposisiVarians(baseAgg, actualAgg);

  // ===== Batch 5 — F035: skor kesehatan eksekutif (explainable) =====
  const totalDebit = journalLines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
  const ledgerSeimbang = totalDebit === totalCredit && totalDebit > 0;
  const totalTagihanAktif = await db.invoice.aggregate({ where: { tenantId, status: { in: ["issued", "partially_paid", "overdue", "paid"] } }, _sum: { totalAmount: true } });
  const rasioKas = totalTagihanAktif._sum.totalAmount ? Math.min(1, revenueYtd / totalTagihanAktif._sum.totalAmount) : 0;
  const now2 = new Date();
  const kepatuhanTerlambat =
    complianceItems.filter((c) => c.dueDate && c.dueDate < now2).length +
    licenses.filter((l) => l.expiresAt < now2).length;
  const sla = hitungSla(supplierOrders);
  const pertumbuhanPct = baseAgg.volume
    ? Math.round(((actualAgg.volume - baseAgg.volume) / baseAgg.volume) * 100)
    : actualAgg.volume > 0 ? 100 : 0;
  const kesehatan = skorKesehatan({
    ledgerSeimbang,
    rasioKasTerekonsiliasi: rasioKas,
    keberangkatanTerblokirHard: hardBlocked.length,
    totalKeberangkatanAktif: departures.filter((d) => ["draft", "open", "closed"].includes(d.status)).length,
    kepatuhanTerlambat,
    pemasokSlaPct: sla.slaScore,
    pertumbuhanPct,
  });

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
                      className="w-full max-w-14 rounded-t-lg bg-gradient-to-t from-pine-700 to-pine-500"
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
                  <span className="font-bold text-pine-900">{f.n}</span>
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
                    <span className="font-bold text-pine-900">{d.reserved}/{d.capacity} · {tanggal(d.departureDate)}</span>
                  </div>
                  <div className="mt-1">
                    <ProgressBar value={d.reserved} max={d.capacity} tone={d.reserved >= d.capacity ? "bg-emerald-500" : d.reserved / Math.max(d.capacity, 1) > 0.7 ? "bg-zamrud-500" : "bg-pine-500"} />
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
                  <span className="font-bold text-pine-900">{rupiahShort(a.kum)}{a.target ? ` / ${rupiahShort(a.target)}` : ""}</span>
                </div>
                <div className="mt-1">
                  <ProgressBar value={a.kum} max={a.target > 0 ? Math.max(a.target, a.kum) : maxAgen} tone={a.target > 0 && a.kum >= a.target ? "bg-emerald-500" : "bg-violet-500"} />
                </div>
              </div>
            ))}
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-bold text-pine-900">Sumber lead</p>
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

      {/* ===== Batch 5 — F033 repeat purchase ===== */}
      <Card className="mt-6">
        <CardHeader
          title="Repeat purchase jamaah (F033)"
          desc="Jamaah dengan ≥2 booking terkonfirmasi — dari BookingPilgrim, bukan tebakan nama. Ambang privasi: hanya agregat + nama tanpa kontak."
        />
        {repeatPilgrims.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Belum ada jamaah repeat — peluang alumni campaign (F019).</p>
        ) : (
          <div className="px-5 py-4">
            <div className="mb-3 flex items-center gap-4 text-xs">
              <span><b className="text-pine-900">{repeatPilgrims.length}</b> jamaah repeat</span>
              <span>dari <b>{perPilgrimCount.size}</b> jamaah aktif</span>
              <span className="font-bold text-emerald-700">tingkat repeat {repeatRate}%</span>
            </div>
            <div className="space-y-2">
              {repeatPilgrims.slice(0, 8).map((x) => (
                <div key={x.nama} className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-2 text-sm">
                  <span className="font-semibold text-pine-950">{x.nama}</span>
                  <span className="text-xs font-bold text-emerald-700">{x.n}× perjalanan</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* ===== Batch 5 — F034 dekomposisi varians ===== */}
      <Card className="mt-5">
        <CardHeader
          title="Dekomposisi varians penjualan (F034)"
          desc="ΔRevenue = ΔVolume × Harga₀ + Volume₁ × ΔHarga — identitas eksak tanpa sisa interaksi. Bulan berjalan vs bulan lalu (booking terkonfirmasi)."
        />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-[10px] font-bold uppercase text-slate-400">Δ Total</p>
            <p className={`mt-1 text-lg font-extrabold ${varians.deltaTotal >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              {varians.deltaTotal >= 0 ? "+" : ""}{rupiahShort(varians.efekVolume + varians.efekHarga)}
            </p>
            <p className="text-[11px] text-slate-400">{actualAgg.volume} vs {baseAgg.volume} booking</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-[10px] font-bold uppercase text-slate-400">Efek volume</p>
            <p className={`mt-1 text-lg font-extrabold ${varians.efekVolume >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              {varians.efekVolume >= 0 ? "+" : ""}{rupiahShort(varians.efekVolume)}
            </p>
            <p className="text-[11px] text-slate-400">Δvolume {varians.deltaVolume} × harga awal {rupiahShort(baseAgg.hargaRata)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-[10px] font-bold uppercase text-slate-400">Efek harga</p>
            <p className={`mt-1 text-lg font-extrabold ${varians.efekHarga >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              {varians.efekHarga >= 0 ? "+" : ""}{rupiahShort(varians.efekHarga)}
            </p>
            <p className="text-[11px] text-slate-400">volume aktual {actualAgg.volume} × Δharga {rupiahShort(varians.deltaHarga)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-[10px] font-bold uppercase text-slate-400">Harga rata-rata</p>
            <p className="mt-1 text-lg font-extrabold text-pine-900">{rupiahShort(actualAgg.hargaRata)}</p>
            <p className="text-[11px] text-slate-400">sebelumnya {rupiahShort(baseAgg.hargaRata)}</p>
          </div>
        </div>
      </Card>

      {/* ===== Batch 5 — F035 skor kesehatan ===== */}
      <Card className="mt-5">
        <CardHeader
          title="Skor kesehatan eksekutif — EXPLAINABLE (F035)"
          desc="Komposit 5 komponen dengan bobot TERBUKA (keuangan 30 · operasional 25 · kepatuhan 20 · pemasok 15 · pertumbuhan 10). Berbeda dari skor industri yang bobotnya rahasia — MHUTU menampilkan setiap faktor."
        />
        <div className="flex flex-wrap items-center gap-6 px-5 py-4">
          <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl bg-pine-950 text-white">
            <span className="text-3xl font-extrabold">{kesehatan.total}</span>
            <span className="text-[10px] font-bold uppercase text-zamrud-300">dari 100</span>
          </div>
          <div className="grid min-w-0 flex-1 gap-2">
            {kesehatan.rinci.map((r) => (
              <div key={r.nama} className="flex items-center gap-3">
                <span className="w-28 shrink-0 text-xs font-bold text-pine-950">{r.nama} <span className="font-normal text-slate-400">(bobot {r.bobot})</span></span>
                <div className="flex-1"><ProgressBar value={r.skor} max={r.bobot} tone={r.skor / r.bobot >= 0.8 ? "bg-emerald-500" : r.skor / r.bobot >= 0.5 ? "bg-zamrud-500" : "bg-rose-500"} /></div>
                <span className="w-10 text-right text-xs font-bold text-pine-900">{r.skor}</span>
                <span className="hidden w-72 text-[10px] text-slate-400 sm:block">{r.catatan}</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Batasan demo: angka diambil langsung dari tabel domain (receipt, lead, departure, commission) — tidak ada angka
        ganda atau estimasi. Analitik prediktif/AI ( forecasting permintaan, scoring lead) sengaja ditunda sampai data
        pilot riil tersedia (P20), sesuai prinsip AI safety blueprint.
      </p>
    </>
  );
}
