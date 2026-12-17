import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, type Role } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal, hariLagi } from "@/lib/format";

export const metadata = { title: "Jamaah" };

const DOK_UTAMA = ["paspor", "foto_4x6", "ktp", "kartu_vaksin", "buku_manasik"];

function kelengkapan(docs: { docType: string; status: string }[]) {
  const verified = docs.filter((d) => DOK_UTAMA.includes(d.docType) && d.status === "terverifikasi").length;
  return { verified, total: DOK_UTAMA.length };
}

export default async function JamaahPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; q?: string }>;
}) {
  const user = await requireUser("jamaah");
  const { err, q } = await searchParams;

  const pilgrims = await db.pilgrim.findMany({
    where: {
      tenantId: user.tenantId,
      ...(q ? { fullName: { contains: q } } : {}),
    },
    include: {
      documents: true,
      bookingPilgrims: { include: { booking: { include: { departure: true } } } },
    },
    orderBy: { fullName: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Jamaah 360°"
        desc="Satu profil jamaah untuk seluruh divisi. Paspor hanya tampil ter-mask; verifikasi dokumen dicatat di audit trail."
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">Permintaan tidak sah atau data tidak ditemukan pada tenant aktif.</Alert></div>
      ) : null}

      <form className="mb-5 flex gap-2" action="/app/jamaah">
        <input name="q" defaultValue={q ?? ""} className="input max-w-xs" placeholder="Cari nama jamaah…" />
        <button type="submit" className="btn-primary btn-sm">Cari</button>
        {q ? <Link href="/app/jamaah" className="btn-ghost btn-sm">Reset</Link> : null}
      </form>

      {pilgrims.length === 0 ? (
        <Card><EmptyState title="Belum ada jamaah" desc="Jamaah dibuat otomatis saat lead dikonversi di modul CRM." /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {pilgrims.map((p) => {
            const { verified, total } = kelengkapan(p.documents);
            const pasporExpiry = p.passportExpiry ? hariLagi(p.passportExpiry) : null;
            const pasporWarn = pasporExpiry !== null && pasporExpiry < 240;
            const bookingAktif = p.bookingPilgrims.filter((bp) => ["draft", "pending_payment", "confirmed"].includes(bp.booking.status));
            return (
              <Link key={p.id} href={`/app/jamaah/${p.id}`} className="card block p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-sm font-extrabold text-gold-400">
                    {p.fullName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-navy-950">{p.fullName}</p>
                    <p className="text-xs text-slate-500">{p.phone ?? "—"}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <Badge s={p.documents.find((d) => d.docType === "paspor")?.status ?? "belum_ada"} />
                  {pasporWarn ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                      Paspor &lt; {Math.max(pasporExpiry ?? 0, 0)} hari
                    </span>
                  ) : null}
                  {p.passportMasked ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">{p.passportMasked}</span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">paspor belum dicatat</span>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs font-semibold text-slate-500">Dokumen utama</span>
                  <span className={`text-xs font-extrabold ${verified === total ? "text-emerald-600" : "text-amber-600"}`}>
                    {verified}/{total}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {bookingAktif.length > 0
                    ? `${bookingAktif.length} booking aktif · keberangkatan ${tanggal(bookingAktif[0].booking.departure.departureDate)}`
                    : "Belum ada booking aktif"}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
