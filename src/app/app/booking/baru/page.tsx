import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Alert, Badge } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { buatBooking } from "../actions";

export const metadata = { title: "Booking Baru" };

export default async function BookingBaruPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; departureId?: string; nama?: string }>;
}) {
  const user = await requireUser("booking");
  const { err, departureId, nama } = await searchParams;
  const uang = canSeeMoney(user.role);

  const [departures, pilgrims, leads, agents] = await Promise.all([
    db.departure.findMany({
      where: { tenantId: user.tenantId, status: "open", departureDate: { gte: new Date() } },
      include: { package: true },
      orderBy: { departureDate: "asc" },
    }),
    db.pilgrim.findMany({ where: { tenantId: user.tenantId, recordStatus: "aktif" }, orderBy: { fullName: "asc" } }),
    db.lead.findMany({ where: { tenantId: user.tenantId, status: { in: ["kualifikasi"] } }, orderBy: { name: "asc" } }),
    db.agent.findMany({ where: { tenantId: user.tenantId, status: "aktif" }, orderBy: { code: "asc" } }),
  ]);

  const preselect = departureId ? Number(departureId) : null;
  const preselected = departures.find((d) => d.id === preselect) ?? null;

  const pesanErr: Record<string, string> = {
    jamaah: "Pilih minimal satu jamaah untuk booking.",
    oversell: "Reservasi ditolak — kursi tidak mencukupi. Stok diperiksa ulang secara atomik di server.",
    duplikat: `Jamaah berikut sudah terdaftar pada keberangkatan ini: ${nama ?? ""}`,
    tutup: "Keberangkatan sudah tutup.",
    cutoff: "Melewati cutoff penjualan keberangkatan ini.",
    tidak_ditemukan: "Keberangkatan tidak ditemukan.",
    kuota_langganan: "Kuota booking bulan ini pada paket langganan aktif sudah habis — naikkan paket di menu Langganan & Kuota atau lanjutkan bulan depan.",
  };

  return (
    <>
      <Link href="/app/booking" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-navy-600 hover:underline">
        ← Kembali ke daftar booking
      </Link>

      <PageHeader
        title="Booking Baru"
        desc="Pilih keberangkatan, jamaah, dan sumber lead/agen. Kursi direservasi atomik saat disimpan — dua petugas yang memperebutkan kursi terakhir tidak bisa oversell."
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div>
      ) : null}

      <form action={buatBooking} className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="1 · Keberangkatan" desc="Hanya keberangkatan berstatus buka dengan cutoff belum lewat." />
            <div className="space-y-2 px-5 py-4">
              {departures.map((d) => {
                const sisa = d.capacity - d.reserved;
                const disabled = sisa <= 0;
                return (
                  <label
                    key={d.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 transition ${
                      preselect === d.id ? "border-navy-500 bg-navy-50 ring-2 ring-navy-500/20" : "border-slate-200 hover:bg-slate-50"
                    } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="departureId"
                        value={d.id}
                        defaultChecked={preselect === d.id}
                        disabled={disabled}
                        className="h-4 w-4 accent-navy-900"
                      />
                      <span>
                        <span className="block text-sm font-bold text-navy-950 font-mono">{d.code}</span>
                        <span className="block text-xs text-slate-500">{d.package.name} · {tanggal(d.departureDate)}</span>
                      </span>
                    </span>
                    <span className={`text-xs font-bold ${sisa <= 3 ? "text-rose-600" : "text-emerald-700"}`}>
                      {disabled ? "Penuh" : `sisa ${sisa} kursi`}
                    </span>
                  </label>
                );
              })}
              {departures.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Tidak ada keberangkatan terbuka.</p> : null}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="2 · Jamaah"
              desc="Hanya jamaah yang belum terdaftar pada keberangkatan terpilih yang dapat diproses (duplikasi diblokir server)."
            />
            <div className="grid gap-2 px-5 py-4 sm:grid-cols-2">
              {pilgrims.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm transition hover:bg-slate-50">
                  <input type="checkbox" name="pilgrimIds" value={p.id} className="h-4 w-4 accent-emerald-600" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-950">{p.fullName}</span>
                    <span className="block truncate text-[11px] text-slate-500">{p.passportMasked ?? "paspor belum dicatat"}</span>
                  </span>
                </label>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="3 · Atribusi & diskon" />
            <div className="space-y-4 px-5 py-4">
              <div>
                <label className="label" htmlFor="leadId">Lead asal (opsional)</label>
                <select id="leadId" name="leadId" className="input">
                  <option value="">— tanpa lead (walk-in) —</option>
                  {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">Hanya lead berkualifikasi; konversi akan dicatat sebagai atribusi penjualan.</p>
              </div>
              <div>
                <label className="label" htmlFor="agentId">Agen (opsional)</label>
                <select id="agentId" name="agentId" className="input">
                  <option value="">— penjualan langsung —</option>
                  {agents.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.displayName}</option>)}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">Komisi dihitung hanya dari penjualan yang dibayar — bukan dari rekrutmen.</p>
              </div>
              <div>
                <label className="label" htmlFor="discount">Diskon (rupiah)</label>
                <input id="discount" name="discount" inputMode="numeric" className="input" placeholder="0" />
                <p className="mt-1 text-[11px] text-slate-500">Harga per jamaah mengikuti harga terpublikasi paket (snapshot).</p>
              </div>
              {preselected && uang ? (
                <div className="rounded-xl bg-navy-50 p-3 ring-1 ring-inset ring-navy-100">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Estimasi (keberangkatan terpilih)</p>
                  <p className="mt-1 text-sm font-bold text-navy-950">
                    {rupiah(preselected.package.publishedPriceAmount)} × jumlah jamaah
                  </p>
                </div>
              ) : null}
              <button type="submit" className="btn-primary w-full" disabled={departures.length === 0}>
                Simpan &amp; reservasi kursi
              </button>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Booking tersimpan sebagai <Badge s="draft" /> — invoice diterbitkan pada langkah berikutnya di daftar booking.
              </p>
            </div>
          </Card>
        </div>
      </form>
    </>
  );
}
