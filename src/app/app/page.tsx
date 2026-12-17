import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney, canAccess } from "@/lib/auth";
import { KpiCard, Card, CardHeader, Badge, Icon, Alert, PageHeader, ProgressBar } from "@/components/ui";
import { rupiah, rupiahShort, tanggal, hariLagi } from "@/lib/format";
import { label, readinessDecision } from "@/lib/state";

export const metadata = { title: "Dashboard" };

const LEAD_STAGES = ["baru", "dihubungi", "kualifikasi", "konversi", "hilang"] as const;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ ditolak?: string }>;
}) {
  const user = await requireUser("dashboard");
  const { ditolak } = await searchParams;
  const uang = canSeeMoney(user.role);

  const [
    leadGroups,
    pilgrimCount,
    departures,
    bookingGroups,
    invoiceGroups,
    receiptQueue,
    licenses,
    complianceOpen,
    audits,
    outboxStats,
  ] = await Promise.all([
    db.lead.groupBy({ by: ["status"], _count: { _all: true }, where: { tenantId: user.tenantId } }),
    db.pilgrim.count({ where: { tenantId: user.tenantId, recordStatus: "aktif" } }),
    db.departure.findMany({
      where: { tenantId: user.tenantId, status: "open", departureDate: { gte: new Date() } },
      include: { package: true, readiness: true },
      orderBy: { departureDate: "asc" },
      take: 4,
    }),
    db.booking.groupBy({ by: ["status"], _count: { _all: true }, where: { tenantId: user.tenantId } }),
    db.invoice.groupBy({ by: ["status"], _count: { _all: true }, where: { tenantId: user.tenantId } }),
    db.receipt.findMany({
      where: { tenantId: user.tenantId, verificationStatus: { in: ["pending_reconciliation", "exception"] } },
      include: { booking: true },
      orderBy: { receivedAt: "asc" },
    }),
    db.license.findMany({ where: { tenantId: user.tenantId, status: "aktif" }, orderBy: { expiresAt: "asc" } }),
    db.complianceItem.count({ where: { tenantId: user.tenantId, status: "terbuka" } }),
    db.auditEvent.findMany({ where: { tenantId: user.tenantId }, orderBy: { occurredAt: "desc" }, take: 7 }),
    db.outboxEvent.groupBy({ by: ["status"], _count: { _all: true }, where: { tenantId: user.tenantId } }),
  ]);

  const leadCount = Object.fromEntries(leadGroups.map((g) => [g.status, g._count._all]));
  const bookingCount = Object.fromEntries(bookingGroups.map((g) => [g.status, g._count._all]));
  const invoiceCount = Object.fromEntries(invoiceGroups.map((g) => [g.status, g._count._all]));
  const outboxCount = Object.fromEntries(outboxStats.map((g) => [g.status, g._count._all]));
  const pipelineAktif = (leadCount.baru ?? 0) + (leadCount.dihubungi ?? 0) + (leadCount.kualifikasi ?? 0);
  const maxStage = Math.max(...LEAD_STAGES.map((s) => leadCount[s] ?? 0), 1);

  const departuresView = departures.map((d) => {
    const decision = readinessDecision(d.readiness);
    const selesai = d.readiness.filter((c) => c.status === "ready").length;
    return { d, decision, selesai, total: d.readiness.length || 1 };
  });

  const licenseWarning = licenses
    .map((l) => ({ l, hari: hariLagi(l.expiresAt) }))
    .filter((x) => x.hari !== null && x.hari <= 60);

  const pendingRec = receiptQueue.filter((r) => r.verificationStatus === "pending_reconciliation").length;
  const exceptionRec = receiptQueue.filter((r) => r.verificationStatus === "exception").length;

  return (
    <>
      <PageHeader
        title={`Selamat datang, ${user.name.split(" ").slice(0, 2).join(" ")}`}
        desc={`Ringkasan operasional ${user.tenantName} — diperbarui dari data tenant aktif.`}
      />

      {ditolak ? (
        <div className="mb-5">
          <Alert kind="warning">
            Akses ke halaman <b>{ditolak}</b> tidak tersedia untuk peran Anda. Ini contoh prinsip
            <b> deny-by-default</b> yang diterapkan di server, bukan hanya disembunyikan di menu.
          </Alert>
        </div>
      ) : null}

      {/* KPI utama */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Pipeline lead aktif"
          value={pipelineAktif}
          sub={`${leadCount.baru ?? 0} baru · ${leadCount.dihubungi ?? 0} dihubungi · ${leadCount.kualifikasi ?? 0} kualifikasi`}
          icon={<Icon name="leads" className="h-5 w-5" />}
          accent="navy"
        />
        <KpiCard
          label="Jamaah terdaftar"
          value={pilgrimCount}
          sub={`${bookingCount.confirmed ?? 0} booking dikonfirmasi · ${bookingCount.pending_payment ?? 0} menunggu bayar`}
          icon={<Icon name="jamaah" className="h-5 w-5" />}
          accent="emerald"
        />
        <KpiCard
          label="Rekonsiliasi antrean"
          value={pendingRec + exceptionRec}
          sub={exceptionRec > 0 ? `${exceptionRec} eksepsi perlu tindakan finance` : "Semua bukti bersih"}
          icon={<Icon name="uang" className="h-5 w-5" />}
          accent={exceptionRec > 0 ? "rose" : "navy"}
        />
        <KpiCard
          label="Tugas kepatuhan terbuka"
          value={complianceOpen}
          sub={licenseWarning.length > 0 ? `Perhatian: ${licenseWarning.length} izin mendekati jatuh tempo` : "Izin dalam masa berlaku"}
          icon={<Icon name="perisai" className="h-5 w-5" />}
          accent={licenseWarning.length > 0 ? "gold" : "navy"}
        />
      </div>

      {/* KPI keuangan (hanya peran berizin) */}
      {uang ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Invoice lunas" value={invoiceCount.paid ?? 0} sub="Bukti terekonsiliasi penuh" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
          <KpiCard label="Dibayar sebagian" value={invoiceCount.partially_paid ?? 0} sub="Menunggu pelunasan cicilan" icon={<Icon name="jam" className="h-5 w-5" />} accent="gold" />
          <KpiCard label="Jatuh tempo" value={invoiceCount.overdue ?? 0} sub="Perlu penagihan" icon={<Icon name="bahaya" className="h-5 w-5" />} accent="rose" />
          <KpiCard label="Booking aktif" value={(bookingCount.draft ?? 0) + (bookingCount.pending_payment ?? 0) + (bookingCount.confirmed ?? 0)} sub={`${bookingCount.completed ?? 0} selesai · ${bookingCount.cancelled ?? 0} batal`} icon={<Icon name="booking" className="h-5 w-5" />} accent="navy" />
        </div>
      ) : (
        <div className="mt-4">
          <Alert kind="info">
            Angka keuangan tidak tersedia untuk peran <b>Sales / Operasional</b> — sesuai kebijakan
            akses data finansial dan data sensitif jamaah pada Developer Pack.
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {/* Keberangkatan */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title="Kesiapan keberangkatan terdekat"
              desc="Gate keberangkatan dengan hard blocker — keputusan mengikuti bukti, bukan rata-rata persentase."
              action={canAccess(user.role, "keberangkatan") ? <Link href="/app/keberangkatan" className="btn-ghost btn-sm">Semua keberangkatan</Link> : undefined}
            />
            <div className="divide-y divide-slate-100">
              {departuresView.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">Tidak ada keberangkatan terbuka.</p>
              ) : (
                departuresView.map(({ d, decision, selesai, total }) => (
                  <Link key={d.id} href={`/app/keberangkatan/${d.id}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-navy-50/60">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-navy-900 text-white">
                      <span className="text-sm font-extrabold leading-none">{new Date(d.departureDate).getDate()}</span>
                      <span className="text-[10px] font-semibold uppercase">{new Date(d.departureDate).toLocaleString("id-ID", { month: "short" })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-navy-950">{d.code}</p>
                        <Badge>{label(d.status)}</Badge>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {d.package.name} · kapasitas {d.capacity} · terisi {d.reserved}
                      </p>
                      <div className="mt-2 max-w-xs">
                        <ProgressBar value={selesai} max={total} tone={decision.code === "siap" ? "bg-emerald-500" : decision.code === "belum_siap" ? "bg-amber-500" : "bg-rose-500"} />
                      </div>
                    </div>
                    <Badge s={decision.code}>{decision.label}</Badge>
                  </Link>
                ))
              )}
            </div>
          </Card>

          {/* Funnel CRM */}
          {canAccess(user.role, "leads") ? (
            <Card className="mt-5">
              <CardHeader title="Pipeline CRM" desc="Distribusi lead per tahap — transisi mengikuti state machine (baru → dihubungi → kualifikasi → konversi/hilang)." action={<Link href="/app/leads" className="btn-ghost btn-sm">Buka CRM</Link>} />
              <div className="space-y-3 px-5 py-4">
                {LEAD_STAGES.map((s) => (
                  <div key={s} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{label(s)}</span>
                    <div className="h-6 flex-1 rounded-lg bg-slate-100">
                      <div
                        className={`flex h-6 items-center justify-end rounded-lg px-2 text-[11px] font-bold text-white ${s === "konversi" ? "bg-emerald-500" : s === "hilang" ? "bg-slate-400" : "bg-navy-600"}`}
                        style={{ width: `${Math.max(((leadCount[s] ?? 0) / maxStage) * 100, 10)}%` }}
                      >
                        {leadCount[s] ?? 0}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        {/* Kolom kanan */}
        <div className="space-y-5">
          {/* Rekonsiliasi */}
          {uang ? (
            <Card>
              <CardHeader title="Antrean rekonsiliasi" desc="Bukti pembayaran yang menunggu verifikasi finance." action={<Link href="/app/keuangan" className="btn-ghost btn-sm">Keuangan</Link>} />
              <div className="divide-y divide-slate-100">
                {receiptQueue.slice(0, 3).map((r) => (
                  <div key={r.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-navy-950">{r.number}</p>
                      <Badge s={r.verificationStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {r.booking.code} · <b className="text-slate-700">{rupiah(r.amount)}</b>
                    </p>
                    {r.note ? <p className="mt-1 text-[11px] italic text-rose-600">{r.note}</p> : null}
                  </div>
                ))}
                {receiptQueue.length === 0 ? (
                  <p className="px-5 py-6 text-center text-xs text-slate-500">Tidak ada antrean — semua bersih.</p>
                ) : null}
              </div>
            </Card>
          ) : null}

          {/* Peringatan izin */}
          <Card>
            <CardHeader title="Kalender izin" desc="Izin dengan masa berlaku ≤ 60 hari." action={canAccess(user.role, "kepatuhan") ? <Link href="/app/kepatuhan" className="btn-ghost btn-sm">Kepatuhan</Link> : undefined} />
            <div className="divide-y divide-slate-100">
              {licenseWarning.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-500">Tidak ada peringatan izin.</p>
              ) : (
                licenseWarning.map(({ l, hari }) => (
                  <div key={l.id} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-navy-950">{l.licenseType}</p>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        {hari} hari
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{l.licenseNumber} · jatuh tempo {tanggal(l.expiresAt)}</p>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Audit terbaru */}
          <Card>
            <CardHeader title="Aktivitas audit terbaru" desc="Append-only — tidak dapat diubah/dihapus dari aplikasi." action={canAccess(user.role, "audit") ? <Link href="/app/audit" className="btn-ghost btn-sm">Lihat semua</Link> : undefined} />
            <div className="divide-y divide-slate-100">
              {audits.map((a) => (
                <div key={a.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-navy-900">{a.summary}</p>
                    <span className="shrink-0 text-[10px] text-slate-400">{tanggal(a.occurredAt)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {a.actorName} · {a.actorRole} · <span className="font-mono text-[10px] text-slate-400">{a.actionCode}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>

          {/* Outbox */}
          <Card>
            <CardHeader title="Outbox integrasi" desc="Event keluar — terkirim atomik bersama mutasi." action={<Link href="/app/audit#outbox" className="btn-ghost btn-sm">Detail</Link>} />
            <div className="grid grid-cols-3 gap-2 px-5 py-4 text-center">
              {(["pending", "processing", "delivered"] as const).map((s) => (
                <div key={s} className="rounded-xl bg-slate-50 py-3 ring-1 ring-slate-100">
                  <p className="text-lg font-extrabold text-navy-900">{outboxCount[s] ?? 0}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label(s)}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
