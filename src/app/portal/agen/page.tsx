import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Card, CardHeader, Badge, KpiCard, Icon, ProgressBar } from "@/components/ui";
import { rupiah, rupiahShort, tanggal } from "@/lib/format";
import { AGENT_COOKIE } from "@/lib/portal";
import { agentLogout } from "../actions";

export const metadata = { title: "Portal Agen" };

// F031 — Portal agen: komisi, booking teratribusi, progress target tahunan.
// Data hanya milik agen itu sendiri (tenant-scoped + agentId filter) — tidak ada data agen lain.
export default async function PortalAgenPage() {
  const store = await cookies();
  const raw = store.get(AGENT_COOKIE)?.value;
  const id = Number(raw);
  if (!raw || !Number.isInteger(id)) redirect("/portal");

  const agent = await db.agent.findFirst({
    where: { id, status: "aktif" },
    include: {
      tenant: true,
      commissions: { orderBy: { accrualAt: "desc" }, include: { booking: { include: { departure: { include: { package: true } } } } } },
      bookings: { include: { departure: { include: { package: true } }, pilgrims: true } },
    },
  });
  if (!agent) redirect("/portal");

  const tahun = new Date().getFullYear();
  const awalTahun = new Date(`${tahun}-01-01T00:00:00`);
  const kumTahunIni = agent.commissions
    .filter((c) => c.status !== "cancelled" && c.accrualAt >= awalTahun)
    .reduce((s, c) => s + c.basisAmount, 0);
  const belumDibayar = agent.commissions.filter((c) => c.status === "accrued").reduce((s, c) => s + c.amount, 0);
  const dibayar = agent.commissions.filter((c) => c.status === "paid").reduce((s, c) => s + c.amount, 0);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Portal Agen — {agent.tenant.name}</p>
          <h1 className="text-xl font-bold tracking-tight text-pine-950">{agent.displayName}</h1>
          <p className="font-mono text-xs text-slate-400">{agent.code} · mode komisi {agent.commissionMode === "tiered" ? "bertingkat" : agent.commissionMode}</p>
        </div>
        <form action={agentLogout}>
          <button type="submit" className="btn-ghost btn-sm">Keluar</button>
        </form>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={`Kumulatif terekonsiliasi ${tahun}`} value={rupiahShort(kumTahunIni)} sub="dasar perhitungan tingkat komisi" icon={<Icon name="chart" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Komisi belum dibayar" value={rupiah(belumDibayar)} sub={`${agent.commissions.filter((c) => c.status === "accrued").length} akrual aktif`} icon={<Icon name="jam" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Komisi sudah dibayar" value={rupiah(dibayar)} sub="termasuk slip PPh 23" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Booking teratribusi" value={agent.bookings.length} sub={`${agent.bookings.reduce((s, b) => s + b.pilgrims.length, 0)} jamaah`} icon={<Icon name="booking" className="h-5 w-5" />} accent="rose" />
      </div>

      {agent.annualTargetAmount > 0 ? (
        <Card className="mt-5">
          <CardHeader
            title={`Target tahunan ${tahun}`}
            desc={`${rupiahShort(agent.annualTargetAmount)} — progress kumulatif penjualan terekonsiliasi`}
            action={<span className="text-xs font-bold text-pine-900">{Math.min(100, Math.round((kumTahunIni / agent.annualTargetAmount) * 100))}%</span>}
          />
          <div className="px-5 py-4"><ProgressBar value={kumTahunIni} max={agent.annualTargetAmount} tone={kumTahunIni >= agent.annualTargetAmount ? "bg-emerald-500" : "bg-zamrud-500"} /></div>
        </Card>
      ) : null}

      <Card className="mt-5">
        <CardHeader title="Riwayat komisi" desc="Akrual lahir saat pembayaran jamaah terekonsiliasi — bukan saat janji penjualan." />
        {agent.commissions.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Belum ada komisi.</p>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Nomor</th><th>Booking</th><th className="text-right">Basis</th><th className="text-right">Komisi</th><th>Tingkat</th><th>Status</th><th>Tanggal</th></tr>
              </thead>
              <tbody>
                {agent.commissions.slice(0, 12).map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono text-xs font-bold text-pine-900">{c.number}</td>
                    <td className="text-xs">{c.booking.code}<p className="text-[10px] text-slate-400">{c.booking.departure.package.name}</p></td>
                    <td className="text-right text-xs">{rupiah(c.basisAmount)}</td>
                    <td className="text-right text-sm font-bold text-emerald-700">{rupiah(c.amount)}</td>
                    <td className="text-xs">{c.tierName ?? `rate ${(c.rateBps / 100).toFixed(2)}%`}</td>
                    <td><Badge s={c.status} /></td>
                    <td className="text-[11px] text-slate-400">{tanggal(c.accrualAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Portal agen bersifat server-authoritative: angka hanya dari data terekonsiliasi (status server), bukan klaim
        manual. Deposit &amp; reward points tersedia setelah Fase 17/18 — tidak dijanjikan lebih dulu di sini.
      </p>
    </div>
  );
}
