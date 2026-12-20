import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon, LinkButton } from "@/components/ui";
import { aksiAturStruktur, aksiNonaktifkanStruktur, aksiUsulkanStruktur, aksiSetujuiStruktur, aksiTolakStruktur } from "./actions";
import { laporanKepatuhanStruktur } from "@/lib/struktur-approval";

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
  // Batch 8 (ADR-034)
  sudah_ada: "Sudah ada usulan menunggu untuk downline & level yang sama.",
  status: "Usulan sudah diputuskan sebelumnya.",
  peran: "Hanya DIREKTUR yang dapat menyetujui/menolak usulan.",
  sendiri: "Pengusul tidak dapat memutuskan usulannya sendiri (pemisahan tugas).",
};

const PESAN_OK: Record<string, string> = {
  simpan: "Struktur tersimpan.",
  nonaktif: "Struktur dinonaktifkan — akrual baru berhenti untuk baris itu.",
  usulan: "Usulan tercatat — menunggu keputusan DIREKTUR (bukan pengusul).",
  setujui: "Usulan disetujui — struktur baru aktif (anti-siklus divalidasi ulang saat approval).",
  tolak: "Usulan ditolak — struktur tidak diubah.",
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

  // Batch 8 (ADR-034) — usulan perubahan + laporan kepatuhan MLM deterministik.
  const usulan = await db.commissionChangeRequest.findMany({
    where: { tenantId: user.tenantId },
    include: {
      agent: { select: { code: true, displayName: true } },
      upline: { select: { code: true, displayName: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  const usulanMenunggu = usulan.filter((u) => u.status === "menunggu");
  const kepatuhan = await laporanKepatuhanStruktur(db, user.tenantId);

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
          {PESAN_OK[sp.ok] ?? "Tersimpan."}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Baris struktur aktif" value={aktif.length} sub={`total ${struktur.length} baris`} icon={<Icon name="komisi" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Agen aktif" value={agents.length} sub="kandidat downline/upline" icon={<Icon name="jamaah" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Akrual struktur berjalan" value={`Rp ${totalAkrual.toLocaleString("id-ID")}`} sub="komisi Struktur L1–L3 aktif" icon={<Icon name="uang" className="h-5 w-5" />} accent="emerald" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <KpiCard label="Usulan menunggu keputusan" value={usulanMenunggu.length} sub="pemisahan tugas ADR-034 — penyetujui ≠ pengusul" icon={<Icon name="audit" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Temuan kepatuhan" value={kepatuhan.temuan.length} sub={`${kepatuhan.temuan.filter((t) => t.severity === "peringatan").length} peringatan / ${kepatuhan.temuan.filter((t) => t.severity === "info").length} info`} icon={<Icon name="perisai" className="h-5 w-5" />} accent="emerald" />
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
          <button type="submit" className="sm:col-span-2 rounded-xl bg-pine-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-pine-800">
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

      <Card className="mt-6">
        <CardHeader title="Usulkan perubahan (ADR-034)" desc="FINANCE/DIREKTUR mengusulkan; hanya DIREKTUR yang bukan pengusul dapat menyetujui. Anti-siklus divalidasi ulang saat approval — baris struktur hanya lahir dari usulan yang disetujui." />
        <form action={aksiUsulkanStruktur} className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Downline</span>
            <select name="agentId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
              <option value="" disabled>Pilih agen…</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.code} — {a.displayName}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Upline diusulkan</span>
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
            <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Catatan usulan</span>
            <input name="note" placeholder="mis. usulan kesepakatan 2027" className="w-full rounded-xl border-slate-300 text-sm" />
          </label>
          <button type="submit" className="sm:col-span-2 rounded-xl bg-zamrud-500 px-4 py-2.5 text-sm font-bold text-pine-950 hover:bg-zamrud-400">
            Kirim usulan ke DIREKTUR
          </button>
        </form>
      </Card>

      <Card className="mt-6">
        <CardHeader title="Antrean usulan" desc="Usulan tidak pernah dihapus — jejak keputusan penuh (audit STRUKTUR_REQUEST_*)." />
        {usulan.length === 0 ? (
          <EmptyState title="Belum ada usulan" desc="Gunakan form usulan di atas untuk mengusulkan perubahan struktur." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Downline</th><th>Level</th><th>Upline</th><th className="text-right">bps</th><th>Pengusul</th><th>Status</th><th className="text-right">Keputusan</th></tr>
              </thead>
              <tbody>
                {usulan.map((u) => (
                  <tr key={u.id} className={u.status === "menunggu" ? "" : "opacity-60"}>
                    <td className="font-semibold">{u.agent.code} — {u.agent.displayName}</td>
                    <td>L{u.level}</td>
                    <td>{u.upline.code} — {u.upline.displayName}</td>
                    <td className="text-right">{(u.bps / 100).toLocaleString("id-ID")}%</td>
                    <td className="text-xs">{u.requestedByName}<span className="block text-slate-400">{u.requestedByRole}</span></td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        u.status === "menunggu" ? "bg-amber-100 text-amber-800" :
                        u.status === "disetujui" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>{u.status}</span>
                      {u.decidedByName && <span className="mt-1 block text-[11px] text-slate-400">oleh {u.decidedByName}</span>}
                    </td>
                    <td className="text-right">
                      {u.status === "menunggu" && user.role === "DIREKTUR" && user.id !== u.requestedByUserId ? (
                        <div className="flex justify-end gap-1.5">
                          <form action={aksiSetujuiStruktur}>
                            <input type="hidden" name="requestId" value={u.id} />
                            <input type="hidden" name="decideNote" value="" />
                            <button type="submit" className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100">Setujui</button>
                          </form>
                          <form action={aksiTolakStruktur}>
                            <input type="hidden" name="requestId" value={u.id} />
                            <input type="hidden" name="decideNote" value="" />
                            <button type="submit" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">Tolak</button>
                          </form>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-6">
        <CardHeader title="Laporan kepatuhan MLM (deterministik)" desc="Temuan dari struktur aktif dengan angka sumber terlihat — alat bantu pengawasan internal, BUKAN penilaian hukum. Aturan: bps kumulatif per downline ≤ 100% dari basis; komisi tanpa penjualan langsung ditandai; konsentrasi upline dilaporkan."
          action={<LinkButton href="/api/export?jenis=struktur_compliance" variant="ghost">Ekspor CSV</LinkButton>} />
        {kepatuhan.temuan.length === 0 ? (
          <EmptyState title="Tidak ada temuan" desc="Struktur aktif memenuhi seluruh pemeriksaan kepatuhan bawaan." />
        ) : (
          <ul className="space-y-2.5">
            {kepatuhan.temuan.map((t, i) => (
              <li key={i} className={`rounded-xl border px-4 py-3 ${t.severity === "peringatan" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
                <p className="text-sm font-bold text-slate-800">
                  <span className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${t.severity === "peringatan" ? "bg-amber-200 text-amber-900" : "bg-slate-200 text-slate-600"}`}>{t.severity}</span>
                  {t.judul}
                  <span className="ml-2 font-mono text-[11px] text-slate-400">{t.kode}</span>
                </p>
                <p className="mt-1 text-sm text-slate-600">{t.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
