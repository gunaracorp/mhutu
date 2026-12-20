import { db } from "@/lib/db";
import { Card, PageHeader, Badge } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { notFound } from "next/navigation";
import Link from "next/link";

// F040 — Katalog publik white-label: satu sumber katalog tenant → halaman publik.
// Tanpa sesi, tanpa data sensitif: hanya paket berstatus published + jadwal aktif.
export const metadata = { title: "Katalog Paket" };

export default async function KatalogPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await db.tenant.findFirst({
    where: { slug, status: { in: ["trial", "active"] } },
    include: {
      packages: {
        where: { status: "published" },
        include: {
          departures: {
            where: { status: { in: ["open", "closed"] }, departureDate: { gte: new Date() } },
            orderBy: { departureDate: "asc" },
          },
        },
        orderBy: { publishedPriceAmount: "asc" },
      },
    },
  });
  if (!tenant) notFound();

  const sisaKursi = (d: { capacity: number; reserved: number }) => Math.max(0, d.capacity - d.reserved);

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="bg-pine-950 px-4 py-10 text-center sm:py-14">
        <p className="text-xs font-bold uppercase tracking-widest text-zamrud-300">Katalog resmi</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{tenant.name}</h1>
        <p className="mt-2 text-sm text-pine-200">
          Perjalanan ibadah & wisata halal — jadwal dan kuota dari sistem internal tenant, diperbarui otomatis.
        </p>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Paket Tersedia"
          desc="Harga tampil adalah harga publik terverifikasi tenant. Kuota kursi adalah sisa nyata pada sistem (bukan klaim)."
        />

        {tenant.packages.length === 0 ? (
          <Card><p className="px-6 py-10 text-center text-sm text-slate-500">Belum ada paket yang dipublikasikan.</p></Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {tenant.packages.map((p) => (
              <Card key={p.id}>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase text-slate-400">{p.code}</p>
                    <h2 className="text-lg font-bold text-pine-950">{p.name}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{p.description ?? `${p.durationDays} hari — ${p.type}`}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">mulai</p>
                    <p className="text-lg font-extrabold text-emerald-700">{rupiah(p.publishedPriceAmount)}</p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {p.departures.length === 0 ? (
                    <p className="px-5 py-4 text-xs text-slate-500">Jadwal berikutnya akan diumumkan.</p>
                  ) : (
                    p.departures.slice(0, 3).map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <div>
                          <p className="font-mono text-xs font-bold text-pine-900">{d.code}</p>
                          <p className="text-xs text-slate-500">berangkat {tanggal(d.departureDate)}{d.returnDate ? ` · pulang ${tanggal(d.returnDate)}` : ""}</p>
                        </div>
                        <div className="text-right">
                          {sisaKursi(d) > 0 ? (
                            <>
                              <p className="text-sm font-bold text-emerald-700">{sisaKursi(d)} kursi</p>
                              <p className="text-[10px] text-slate-400">dari kapasitas {d.capacity}</p>
                            </>
                          ) : (
                            <Badge s="closed" />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}

        <div className="mt-8 rounded-2xl bg-white p-5 text-sm text-slate-600 ring-1 ring-slate-200">
          <p className="font-bold text-pine-950">Cara mendaftar</p>
          <p className="mt-1">
            Pendaftaran dilayani langsung oleh kantor {tenant.name} dan jaringan agennya — hubungi kantor untuk
            kuota terkini, dokumen persyaratan, dan skema pembayaran resmi. Halaman ini dibuat dari katalog internal
            tenant (MHUTU) — perubahan paket/jadwal di sistem langsung tercermin di sini.
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Didukung MHUTU — Evidence-First Operating System untuk bisnis haji, umrah & wisata halal.
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          <Link href="/" className="font-semibold text-pine-900 hover:underline">← Kembali ke situs utama MHUTU</Link>
        </p>
      </div>
    </div>
  );
}
