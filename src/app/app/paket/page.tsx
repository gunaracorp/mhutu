import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { label } from "@/lib/state";

export const metadata = { title: "Paket" };

const TIPE_LABEL: Record<string, string> = {
  umrah: "Umrah",
  umrah_plus: "Umrah Plus",
  umrah_vip: "Umrah VIP",
  haji_khusus: "Haji Khusus",
};

export default async function PaketPage() {
  const user = await requireUser("paket");
  const uang = canSeeMoney(user.role);

  const packages = await db.package.findMany({
    where: { tenantId: user.tenantId, status: { not: "archived" } },
    include: { departures: { orderBy: { departureDate: "asc" } } },
    orderBy: { code: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Katalog Paket"
        desc="Paket menyimpan harga terpublikasi. Booking menyimpan snapshot harga pada saat dibuat — perubahan harga paket tidak mengubah booking terbit."
      />

      <div className="grid gap-5 md:grid-cols-2">
        {packages.map((pkg) => (
          <Card key={pkg.id} className="flex flex-col">
            <CardHeader
              title={<span className="flex items-center gap-2">{pkg.name} <Badge s={pkg.status} /></span>}
              desc={
                <span className="font-mono text-[11px]">{pkg.code}</span>
              }
            />
            <div className="flex-1 px-5 py-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Harga terpublikasi</p>
                  {uang ? (
                    <p className="mt-0.5 text-xl font-extrabold tracking-tight text-navy-950">{rupiah(pkg.publishedPriceAmount)}</p>
                  ) : (
                    <p className="mt-0.5 text-sm font-semibold text-slate-500">Tersembunyi untuk peran Anda</p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">{pkg.durationDays} hari · {TIPE_LABEL[pkg.type] ?? pkg.type}</p>
                </div>
                <span className="rounded-xl bg-navy-50 px-3 py-2 text-center ring-1 ring-inset ring-navy-100">
                  <span className="block text-lg font-extrabold text-navy-900">{pkg.departures.length}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">gelombang</span>
                </span>
              </div>
              {pkg.description ? <p className="mt-3 text-xs leading-relaxed text-slate-500">{pkg.description}</p> : null}

              {pkg.departures.length > 0 ? (
                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Keberangkatan</p>
                  {pkg.departures.map((d) => {
                    const sisa = d.capacity - d.reserved;
                    return (
                      <Link key={d.id} href={`/app/keberangkatan/${d.id}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition hover:bg-navy-50">
                        <span className="font-mono font-bold text-navy-800">{d.code}</span>
                        <span className="text-slate-500">{tanggal(d.departureDate)}</span>
                        <span className={`font-bold ${sisa <= 3 ? "text-rose-600" : "text-emerald-700"}`}>{sisa} kursi</span>
                        <Badge s={d.status} />
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </Card>
        ))}
      </div>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Catatan Fase berikutnya: kalkulator HPP/margin per paket, snapshot kurs multi-mata uang, dan kontrak
        pemasok per komponen biaya (hotel, tiket, konsumsi) sesuai modul M2 Developer Pack.
      </p>
    </>
  );
}
