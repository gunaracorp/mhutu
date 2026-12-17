import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, ProgressBar } from "@/components/ui";
import { tanggal, hariLagi } from "@/lib/format";
import { readinessDecision } from "@/lib/state";

export const metadata = { title: "Keberangkatan" };

export default async function KeberangkatanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("keberangkatan");
  const { err } = await searchParams;

  const departures = await db.departure.findMany({
    where: { tenantId: user.tenantId },
    include: { package: true, readiness: true, bookings: true },
    orderBy: { departureDate: "asc" },
  });

  const bolehUbahStatus = ["DIREKTUR", "OPERASIONAL"].includes(user.role);

  return (
    <>
      <PageHeader
        title="Keberangkatan"
        desc="Kuota kursi, gate kesiapan, dan status gelombang keberangkatan."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "gate" ? "Release ditolak: gate kesiapan belum terpenuhi (hard blocker)." :
             err === "izin" ? "Perubahan readiness memerlukan peran Operasional/Kepatuhan/Direktur." :
             "Transisi tidak sah."}
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {departures.map((d) => {
          const decision = readinessDecision(d.readiness);
          const sisa = d.capacity - d.reserved;
          const hari = hariLagi(d.departureDate);
          const selesai = d.readiness.filter((c) => c.status === "ready").length;
          return (
            <Card key={d.id} className="flex flex-col">
              <CardHeader
                title={<span className="font-mono">{d.code}</span>}
                desc={`${d.package.name}`}
                action={<Badge s={d.status} />}
              />
              <div className="flex-1 px-5 py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-navy-950">{tanggal(d.departureDate, true)}</span>
                  <span className="font-semibold text-slate-500">
                    {hari !== null && hari >= 0 ? `H-${hari}` : hari !== null ? `+${Math.abs(hari)} hari lewat` : "—"}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-slate-500">Kursi terisi</span>
                    <span className={sisa <= 3 ? "text-rose-600" : "text-navy-700"}>
                      {d.reserved}/{d.capacity} · sisa {sisa}
                    </span>
                  </div>
                  <ProgressBar value={d.reserved} max={d.capacity} tone={sisa <= 3 ? "bg-rose-500" : "bg-emerald-500"} />
                </div>
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-slate-500">Gate kesiapan</span>
                    <span className="text-navy-700">{selesai}/{d.readiness.length} siap</span>
                  </div>
                  <ProgressBar value={selesai} max={d.readiness.length || 1} tone={decision.code === "siap" ? "bg-emerald-500" : decision.code === "belum_siap" ? "bg-amber-500" : "bg-rose-500"} />
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <Badge s={decision.code}>{decision.label}</Badge>
                  <Link href={`/app/keberangkatan/${d.id}`} className="btn-ghost btn-sm">
                    Buka papan readiness
                  </Link>
                </div>
                {bolehUbahStatus && d.status === "open" ? null : null}
              </div>
            </Card>
          );
        })}
      </div>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Keputusan release mengikuti model gate: <b>hard blocker</b> (legalitas &amp; kontrak) mengalahkan persentase —
        keberangkatan dengan butir berisiko tetap ditandai &ldquo;Belum Siap&rdquo; meski rata-rata tinggi.
      </p>
    </>
  );
}
