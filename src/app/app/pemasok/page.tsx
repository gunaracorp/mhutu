import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { rupiahShort, tanggal, tanggalWaktu } from "@/lib/format";
import { label } from "@/lib/state";
import { hitungSla, konsentrasiRisiko, simulasiKeterlambatan, TRANSISI_SUPPLIER_ORDER } from "@/lib/pemasok";
import { tambahPemasok, buatPesanan, ubahStatusPesanan, jalankanSimulasi } from "./actions";

export const metadata = { title: "Pemasok" };

const KATEGORI = ["hotel", "transport", "airline", "catering", "handling", "perlengkapan"];

const ERR: Record<string, string> = {
  nama: "Nama pemasok wajib diisi.",
  form: "Data pesanan tidak lengkap.",
  transisi: "Transisi status tidak sah (aturan state machine).",
  bukti: "Status terpenuhi wajib menyertakan bukti pemenuhan.",
};

export default async function PemasokPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; sim?: string; hari?: string }>;
}) {
  const user = await requireUser("pemasok");
  const { err, sim, hari } = await searchParams;

  const [suppliers, orders, departures] = await Promise.all([
    db.supplier.findMany({ where: { tenantId: user.tenantId }, orderBy: { code: "asc" } }),
    db.supplierOrder.findMany({
      where: { tenantId: user.tenantId },
      include: { supplier: true, departure: true },
      orderBy: { id: "asc" },
    }),
    db.departure.findMany({ where: { tenantId: user.tenantId }, include: { package: true }, orderBy: { departureDate: "asc" } }),
  ]);

  const sla = hitungSla(orders);
  const konsentrasi = konsentrasiRisiko(orders, suppliers);

  // Simulasi what-if (read-only) — bila pemasok terlambat N hari
  const simSupplier = sim ? suppliers.find((s) => s.id === Number(sim)) : null;
  const simHasil = simSupplier
    ? simulasiKeterlambatan(
        orders.map((o) => ({
          supplierId: o.supplierId,
          status: o.status,
          promisedAt: o.promisedAt,
          fulfilledAt: o.fulfilledAt,
          amount: o.amount,
          rateToIdr: o.rateToIdr,
          number: o.number,
          departureDate: o.departure?.departureDate ?? null,
          departureCode: o.departure?.code ?? null,
        })),
        simSupplier.id,
        Number(hari ?? 2),
        new Date()
      )
    : null;

  return (
    <>
      <PageHeader
        title="Pemasok & Keandalan Layanan"
        desc="Skor SLA dihitung hanya dari pemenuhan/dispute terdokumentasi — sampel kecil ditahan. Nilai komitmen memakai kurs lock saat pesanan dibuat."
      />

      {err ? <div className="mb-5"><Alert kind="error">{ERR[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Daftar pemasok + skor SLA */}
          <Card>
            <CardHeader title="Daftar pemasok" desc="Kategori layanan, kontak, dan skor keandalan terdokumentasi." />
            {suppliers.length === 0 ? (
              <EmptyState title="Belum ada pemasok" />
            ) : (
              <div className="divide-y divide-slate-100">
                {suppliers.map((s) => {
                  const per = hitungSla(orders.filter((o) => o.supplierId === s.id));
                  return (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-pine-950">{s.displayName}</p>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{s.category}</span>
                          <Badge s={s.status === "aktif" ? "aktif" : "terbuka"} />
                          {per.slaScore !== null ? (
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${per.slaScore >= 90 ? "bg-emerald-100 text-emerald-800 ring-emerald-200" : per.slaScore >= 70 ? "bg-amber-100 text-amber-800 ring-amber-200" : "bg-rose-100 text-rose-700 ring-rose-200"}`}>
                              SLA {Math.round(per.slaScore)}%
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-inset ring-slate-200">SLA ditahan</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {s.code} · {per.fulfilled} terpenuhi · {per.disputed} bermasalah · {per.sampleNote}
                        </p>
                        {per.onTimeRate !== null ? (
                          <p className="text-[11px] text-slate-400">ketepatan waktu janji: {Math.round(per.onTimeRate * 100)}%</p>
                        ) : null}
                      </div>
                      <form action={jalankanSimulasi} className="flex items-center gap-1.5">
                        <input type="hidden" name="supplierId" value={s.id} />
                        <input name="delayHari" type="number" min={1} max={30} defaultValue={2} className="input !w-16 !py-1.5 text-xs" aria-label="Simulasi terlambat berapa hari" />
                        <button type="submit" className="btn-sm btn-ghost">Simulasi telat</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Pesanan layanan */}
          <Card>
            <CardHeader title={`Pesanan layanan (${orders.length})`} desc="Dipesan → Dikonfirmasi → Terpenuhi (wajib bukti) / Bermasalah / Dibatalkan." />
            {orders.length === 0 ? (
              <EmptyState title="Belum ada pesanan" />
            ) : (
              <div className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const nexts = TRANSISI_SUPPLIER_ORDER[o.status] ?? [];
                  return (
                    <div key={o.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-pine-900">{o.number}</span>
                            <Badge s={o.status} />
                            {o.departure ? <span className="text-[11px] text-slate-500">untuk {o.departure.code}</span> : null}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{o.serviceDesc}</p>
                          <p className="text-[11px] text-slate-400">
                            {o.supplier.displayName} · {o.amount.toLocaleString("id-ID")} {o.currency} × {o.rateToIdr.toLocaleString("id-ID")} = {rupiahShort(o.amount * o.rateToIdr)}
                            {o.promisedAt ? ` · janji ${tanggal(o.promisedAt)}` : ""}
                            {o.fulfilledAt ? ` · dipenuhi ${tanggalWaktu(o.fulfilledAt)}` : ""}
                          </p>
                          {o.evidenceNote ? <p className="text-[11px] italic text-emerald-700">bukti: {o.evidenceNote}</p> : null}
                        </div>
                      </div>
                      {nexts.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {nexts.map((n) => (
                            <form key={n} action={ubahStatusPesanan} className="flex items-center gap-1.5">
                              <input type="hidden" name="orderId" value={o.id} />
                              <input type="hidden" name="next" value={n} />
                              {n === "terpenuhi" ? (
                                <input name="evidenceNote" className="input !w-52 !py-1.5 text-xs" placeholder="bukti (cth. voucher hotel)" aria-label="Bukti pemenuhan" />
                              ) : null}
                              <button type="submit" className={`btn-sm ${n === "terpenuhi" ? "btn-emerald" : n === "bermasalah" ? "btn-rose" : "btn-ghost"}`}>
                                → {label(n)}
                              </button>
                            </form>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
            <form action={buatPesanan} className="grid gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="supplierId">Pemasok</label>
                <select id="supplierId" name="supplierId" className="input">
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.displayName}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="departureId">Keberangkatan</label>
                <select id="departureId" name="departureId" className="input">
                  <option value="">— tidak ditautkan —</option>
                  {departures.map((d) => <option key={d.id} value={d.id}>{d.code} ({d.package.name})</option>)}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="label" htmlFor="serviceDesc">Layanan</label>
                <input id="serviceDesc" name="serviceDesc" className="input" placeholder="cth. 40 kamar Makkah 5 malam" />
              </div>
              <div>
                <label className="label" htmlFor="amount">Nilai</label>
                <input id="amount" name="amount" type="number" className="input" placeholder="58000" />
              </div>
              <div>
                <label className="label" htmlFor="currency">Mata uang</label>
                <select id="currency" name="currency" className="input">
                  <option value="SAR">SAR</option><option value="USD">USD</option><option value="IDR">IDR</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="rateToIdr">Kurs lock (IDR)</label>
                <input id="rateToIdr" name="rateToIdr" type="number" defaultValue={4200} className="input" />
              </div>
              <div>
                <label className="label" htmlFor="promisedAt">Janji pemenuhan</label>
                <input id="promisedAt" name="promisedAt" type="date" className="input" />
              </div>
              <div className="sm:col-span-3">
                <button type="submit" className="btn-primary btn-sm">Buat pesanan</button>
              </div>
            </form>
          </Card>
        </div>

        {/* Kolom kanan */}
        <div className="space-y-5">
          {simSupplier && simHasil ? (
            <Card className="ring-2 ring-zamrud-300">
              <CardHeader title="Simulasi keterlambatan (read-only)" desc={`Jika ${simSupplier.displayName} terlambat ${hari} hari, apa yang jadi kritis?`} />
              <div className="divide-y divide-slate-100">
                {simHasil.length === 0 ? (
                  <p className="px-5 py-4 text-xs text-slate-500">Tidak ada pesanan aktif untuk pemasok ini.</p>
                ) : simHasil.map((h) => (
                  <div key={h.number} className="px-5 py-3 text-xs">
                    <p className="font-mono font-bold text-pine-900">{h.number}{h.departureCode ? ` → ${h.departureCode}` : ""}</p>
                    <p className="mt-0.5 text-slate-600">pemenuhan tertunda: {h.tanggalBaru ? tanggal(h.tanggalBaru) : "—"}</p>
                    <p className={`mt-0.5 font-semibold ${h.kritis ? "text-rose-700" : "text-emerald-700"}`}>
                      {h.kritis ? "KRITIS — " : ""}{h.alasan}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Konsentrasi risiko" desc="Pangsa nilai komitmen aktif per pemasok (IDR, kurs lock)." />
            {konsentrasi.length === 0 ? (
              <EmptyState title="Belum ada komitmen aktif" />
            ) : (
              <div className="space-y-3 px-5 py-4">
                {konsentrasi.map((k) => (
                  <div key={k.supplier.id}>
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-pine-900">{k.supplier.displayName}</span>
                      <span className="text-slate-500">{k.pangsaPct.toFixed(0)}% · {rupiahShort(k.nilaiIdr)}</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className={`h-1.5 rounded-full ${k.pangsaPct > 50 ? "bg-rose-500" : k.pangsaPct > 30 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, k.pangsaPct)}%` }} />
                    </div>
                    {k.pangsaPct > 50 ? <p className="mt-1 text-[10px] font-semibold text-rose-600">Konsentrasi &gt; 50% — siapkan pemasok cadangan.</p> : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Ringkasan SLA tenant" />
            <dl className="space-y-2 px-5 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Pesanan aktif</dt><dd className="font-bold">{sla.totalOrder}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Terpenuhi</dt><dd className="font-bold text-emerald-600">{sla.fulfilled}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Bermasalah</dt><dd className="font-bold text-rose-600">{sla.disputed}</dd></div>
            </dl>
            <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
              {sla.sampleNote}. Skor bukan opini — hanya dari catatan status pesanan. Pengadaan, penerimaan barang, dan stock opname (F015–F016) masuk backlog Fase 16.
            </p>
          </Card>

          <Card>
            <CardHeader title="Tambah pemasok" />
            <form action={tambahPemasok} className="space-y-3 px-5 py-4">
              <div><label className="label" htmlFor="displayName">Nama</label><input id="displayName" name="displayName" className="input" placeholder="Hotel Darul Taqwa" /></div>
              <div><label className="label" htmlFor="category">Kategori</label>
                <select id="category" name="category" className="input">{KATEGORI.map((k) => <option key={k} value={k}>{k}</option>)}</select>
              </div>
              <div><label className="label" htmlFor="contactName">Kontak</label><input id="contactName" name="contactName" className="input" placeholder="Nama pic" /></div>
              <div><label className="label" htmlFor="phone">Telepon</label><input id="phone" name="phone" className="input" placeholder="+966…" /></div>
              <button type="submit" className="btn-primary btn-sm w-full">Daftarkan pemasok</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
