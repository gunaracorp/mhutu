import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { label, readinessDecision } from "@/lib/state";
import { ubahReadiness, ubahStatusKeberangkatan } from "../actions";


export default async function KeberangkatanDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  const { id } = await params;
  const { err } = await searchParams;
  const user = await requireUser("keberangkatan");
  const departId = Number(id);
  if (!Number.isInteger(departId)) notFound();

  const d = await db.departure.findUnique({
    where: { id: departId },
    include: {
      package: true,
      readiness: { orderBy: [{ isHardBlocker: "desc" }, { checkCode: "asc" }] },
      bookings: { include: { pilgrims: { include: { pilgrim: true } }, agent: true } },
    },
  });
  if (!d || d.tenantId !== user.tenantId) notFound();

  const uang = canSeeMoney(user.role);
  const decision = readinessDecision(d.readiness);
  const bolehUbahReadiness = ["DIREKTUR", "OPERASIONAL", "KEPATUHAN"].includes(user.role);
  const bolehUbahStatus = ["DIREKTUR", "OPERASIONAL"].includes(user.role);
  const nextStatuses = ({ draft: ["open", "closed"], open: ["closed", "departed"], closed: ["open"], departed: ["completed"], completed: [] } as Record<string, string[]>)[d.status] ?? [];

  return (
    <>
      <Link href="/app/keberangkatan" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-pine-600 hover:underline">
        ← Semua keberangkatan
      </Link>

      <PageHeader
        title={`Keberangkatan ${d.code}`}
        desc={`${d.package.name} · ${tanggal(d.departureDate, true)}${d.returnDate ? ` — ${tanggal(d.returnDate, true)}` : ""} · kapasitas ${d.capacity} kursi, terisi ${d.reserved}`}
        action={
          bolehUbahStatus && nextStatuses.length > 0 ? (
            <div className="flex gap-2">
              {nextStatuses.map((s) => (
                <form key={s} action={ubahStatusKeberangkatan}>
                  <input type="hidden" name="departId" value={d.id} />
                  <input type="hidden" name="next" value={s} />
                  <button type="submit" className={`${s === "departed" ? "btn-emerald" : "btn-ghost"} btn-sm`}>
                    {s === "departed" ? "Release keberangkatan" : `Ubah ke ${label(s)}`}
                  </button>
                </form>
              ))}
            </div>
          ) : undefined
        }
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "gate" ? "Release ditolak oleh gate: terdapat hard blocker atau butir terblokir. Selesaikan terlebih dahulu di papan readiness." : "Transisi tidak sah."}
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Papan readiness */}
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader
              title="Papan gate kesiapan (Departure Readiness)"
              desc="Ubah status butir; setiap perubahan menulis audit + event DepartureReadinessChanged."
              action={<Badge s={decision.code}>{decision.label}</Badge>}
            />
            <div className="divide-y divide-slate-100">
              {d.readiness.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-pine-950">
                      {c.label}
                      {c.isHardBlocker ? (
                        <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-rose-700 ring-1 ring-inset ring-rose-200">
                          Hard blocker
                        </span>
                      ) : null}
                    </p>
                    {c.notes ? <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{c.notes}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[10px] font-bold uppercase text-slate-400">{c.ownerRole ?? "—"}</span>
                    <Badge s={c.status} />
                    {bolehUbahReadiness ? (
                      <div className="flex gap-1">
                        {(["ready", "at_risk", "blocked", "unknown"] as const)
                          .filter((s) => s !== c.status)
                          .map((s) => (
                            <form key={s} action={ubahReadiness}>
                              <input type="hidden" name="checkId" value={c.id} />
                              <input type="hidden" name="next" value={s} />
                              <input type="hidden" name="departId" value={d.id} />
                              <button
                                type="submit"
                                className={`rounded-md px-1.5 py-1 text-[10px] font-bold ring-1 ring-inset transition ${
                                  s === "ready" ? "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100"
                                  : s === "at_risk" ? "bg-amber-50 text-amber-800 ring-amber-200 hover:bg-amber-100"
                                  : s === "blocked" ? "bg-rose-50 text-rose-700 ring-rose-200 hover:bg-rose-100"
                                  : "bg-slate-50 text-slate-600 ring-slate-200 hover:bg-slate-100"
                                }`}
                                title={`Set ${label(s)}`}
                              >
                                {label(s)}
                              </button>
                            </form>
                          ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
              {d.readiness.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada butir readiness untuk keberangkatan ini.</p>
              ) : null}
            </div>
          </Card>

          {/* Manifest */}
          <Card>
            <CardHeader
              title={`Manifest & booking (${d.bookings.length})`}
              desc="Jamaah yang terdaftar pada keberangkatan ini melalui booking."
            />
            {d.bookings.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada booking.</p>
            ) : (
              <div className="overflow-x-auto scrollbar-thin">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Booking</th><th>Jamaah</th><th>Agen</th>
                      {uang ? <th className="text-right">Nilai</th> : null}
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="font-mono text-xs font-bold text-pine-800">{b.code}</td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {b.pilgrims.map((bp) => (
                              <Link key={bp.id} href={`/app/jamaah/${bp.pilgrimId}`} className="rounded-full bg-pine-50 px-2 py-0.5 text-[11px] font-semibold text-pine-700 ring-1 ring-inset ring-pine-100 hover:bg-pine-100">
                                {bp.pilgrim.fullName}
                              </Link>
                            ))}
                          </div>
                        </td>
                        <td className="text-xs text-slate-600">{b.agent?.displayName ?? "—"}{b.leadId ? ` · dari lead #${b.leadId}` : ""}</td>
                        {uang ? <td className="text-right text-xs font-bold">{rupiah(b.netAmount)}</td> : null}
                        <td><Badge s={b.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Ringkasan */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Ringkasan" />
            <dl className="space-y-3 px-5 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Kapasitas</dt><dd className="font-bold">{d.capacity} kursi</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Terisi</dt><dd className="font-bold">{d.reserved}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Sisa</dt><dd className={`font-bold ${d.capacity - d.reserved <= 3 ? "text-rose-600" : "text-emerald-700"}`}>{d.capacity - d.reserved}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Cutoff penjualan</dt><dd className="font-bold">{tanggal(d.salesCutoffAt)}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Status</dt><dd><Badge s={d.status} /></dd></div>
              {uang ? (
                <div className="flex justify-between border-t border-slate-100 pt-3">
                  <dt className="text-slate-500">Nilai booking aktif</dt>
                  <dd className="font-bold text-pine-900">
                    {rupiah(d.bookings.filter((b) => b.status !== "cancelled").reduce((s, b) => s + b.netAmount, 0))}
                  </dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Aturan gate" />
            <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-slate-600">
              <li>• <b>Hard blocker</b> (legalitas &amp; kontrak) harus <i>Siap</i> sebelum release.</li>
              <li>• Butir <i>Terblokir</i> apa pun menahan status keberangkatan.</li>
              <li>• Release hanya oleh peran Direktur/Operasional — tercatat di audit dengan event <span className="font-mono">DepartureReleased</span>.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
