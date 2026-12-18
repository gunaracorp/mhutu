import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon } from "@/components/ui";
import { aksiAturStruktur, aksiNonaktifkanStruktur } from "./actions";

export const metadata = { title: "Struktur Komisi" };
export const dynamic = "force-dynamic";

const PESAN_ERR: Record<string, string> = {
  isi: "Formulir belum lengkap.",
  level: "Level harus 1..3.",
  diri_sendiri: "Agen tidak dapat menjadi upline dirinya sendiri.",
  tidak_ditemukan: "Agen downline/upline tidak ditemukan pada tenant ini.",
  upline_nonaktif: "Upline berstatus nonaktif.",
  siklus: "Ditolak: struktur membentuk siklus (upline mencapai downline kembali).",
  bps: "bps harus 0..10000.",
};

export default async function StrukturPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const user = await requireUser("struktur");
  const sp = await searchParams;

  const agents = await db.agent.findMany({
    where: { tenantId: user.tenantId, status: "aktif" },
    orderBy: { code: "asc" },
  });
  const struktur = await db.commissionStructure.findMany({
    where: { tenantId: user.tenantId },
    include: {
      agent: { select: { code: true, displayName: true } },
      upline: { select: { code: true, displayName: true } },
    },
    orderBy: [{ agent: { code: "asc" } }, { level: "asc" }],
  });
  const aktif = struktur.filter((s) => s.active);

  // Ringkasan akrual struktur (komisi bertierName Struktur L*)
  const akrualStruktur = await db.commission.findMany({
    where: { tenantId: user.tenantId, tierName: { startsWith: "Struktur L" }, status: { in: ["accrued", "paid"] } },
    select: { amount: true },
  });
  const totalAkrual = akrualStruktur.reduce((s, k) => s + k.amount, 0);

  return (
    <>
      <PageHeader
        title="Struktur Komisi Multi-Level (ADR-032)"
        desc="Upline memperoleh komisi berjenjang dari BASIS penjualan terekonsiliasi downline (bukan dari nominal komisi downline). Maksimum 3 level; siklus ditolak server; akrual lahir otomatis di dalam transaksi rekonsiliasi yang sama dan ikut terbatal saat receipt di-reversal."
      />

      {sp.err && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {PESAN_ERR[sp.err] ?? "Terjadi kesalahan."}
        </div>
      )}
      {sp.ok && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {sp.ok === "simpan" ? "Struktur tersimpan." : "Struktur dinonaktifkan — akrual baru berhenti untuk baris itu."}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Baris struktur aktif" value={aktif.length} sub={`total ${struktur.length} baris`} icon={<Icon name="komisi" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Agen aktif" value={agents.length} sub="kandidat downline/upline" icon={<Icon name="jamaah" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Akrual struktur berjalan" value={`Rp ${totalAkrual.toLocaleString("id-ID")}`} sub="komisi Struktur L1–L3 aktif" icon={<Icon name="uang" className="h-5 w-5" />} accent="emerald" />
      </div>

      <Card className="mt-6">
        <CardHeader title="Atur rantai upline" desc="Contoh: AG-002 level 1 → AG-001 (50 bps) berarti setiap penjualan AG-002 terekonsiliasi memberi AG-001 komisi 0,5% dari basis." />
        <form action={aksiAturStruktur} className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Downline</span>
            <select name="agentId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
              <option value="" disabled>Pilih agen…</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.displayName}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Upline</span>
            <select name="uplineAgentId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
              <option value="" disabled>Pilih agen…</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.displayName}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Level (1..3)</span>
            <input name="level" type="number" min={1} max={3} required defaultValue={1} className="w-full rounded-xl border-slate-300 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">bps (500 = 5%)</span>
            <input name="bps" type="number" min={0} max={10000} required defaultValue={50} className="w-full rounded-xl border-slate-300 text-sm" />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Catatan (opsional)</span>
            <input name="note" placeholder="mis. kesepakatan 2026" className="w-full rounded-xl border-slate-300 text-sm" />
          </label>
          <button type="submit" className="sm:col-span-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-navy-800">
            Simpan struktur
          </button>
        </form>
      </Card>

      <Card className="mt-6">
        <CardHeader title="Rantai struktur" desc="Baris nonaktif tetap tampil untuk jejak — tidak pernah dihapus." />
        {struktur.length === 0 ? (
          <EmptyState title="Belum ada struktur" desc="Atur rantai upline pertama di form atas." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Downline</th><th>Level</th><th>Upline</th><th className="text-right">bps</th><th>Status</th><th className="text-right">Aksi</th></tr>
              </thead>
              <tbody>
                {struktur.map((s) => (
                  <tr key={s.id} className={s.active ? "" : "opacity-60"}>
                    <td className="font-semibold">{s.agent.code} — {s.agent.displayName}</td>
                    <td>L{s.level}</td>
                    <td>{s.upline.code} — {s.upline.displayName}</td>
                    <td className="text-right">{(s.bps / 100).toLocaleString("id-ID")}%</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                        {s.active ? "aktif" : "nonaktif"}
                      </span>
                    </td>
                    <td className="text-right">
                      {s.active && (
                        <form action={aksiNonaktifkanStruktur}>
                          <input type="hidden" name="structureId" value={s.id} />
                          <button type="submit" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">Nonaktifkan</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
