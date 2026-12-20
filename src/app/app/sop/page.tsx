import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal } from "@/lib/format";
import { cabutSop, setujuiSop, tambahSop } from "./actions";

export const metadata = { title: "SOP Berversi" };

export default async function SopPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("sop");
  const { err } = await searchParams;

  const sops = await db.sopDocument.findMany({
    where: { tenantId: user.tenantId },
    orderBy: [{ code: "asc" }, { createdAt: "desc" }],
  });

  const byCode = new Map<string, typeof sops>();
  for (const s of sops) {
    byCode.set(s.code, [...(byCode.get(s.code) ?? []), s]);
  }
  const efektifCount = sops.filter((s) => s.status === "efektif").length;

  const pesanErr: Record<string, string> = {
    isi: "Kode, judul, dan ringkasan wajib diisi.",
    versi_ada: "Kombinasi kode + versi sudah ada.",
    transisi: "Transisi status SOP tidak sah (draft → efektif → dicabut).",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
  };

  return (
    <>
      <PageHeader
        title="SOP & Prosedur Berversi"
        desc="Proses berhenti bergantung pada ingatan staf: setiap prosedur kunci memiliki versi, tanggal efektif, dan riwayat pencabutan (F046)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="mb-5 flex gap-4 text-xs font-semibold text-slate-600">
        <span>{byCode.size} dokumen</span>
        <span className="text-emerald-700">{efektifCount} versi efektif</span>
        <span className="text-slate-400">{sops.filter((s) => s.status === "draft").length} draft menunggu persetujuan</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-5">
          {byCode.size === 0 ? (
            <Card><EmptyState title="Belum ada SOP terdaftar" desc="Mulai dari prosedur paling kritis: gate keberangkatan, rekonsiliasi dana, dan penanganan kasus." /></Card>
          ) : (
            Array.from(byCode.entries()).map(([code, versi]) => (
              <Card key={code}>
                <CardHeader title={code} desc={versi[0]?.title} />
                <div className="divide-y divide-slate-100">
                  {versi.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-pine-900">{s.version}</span>
                          <Badge s={s.status} />
                          {s.effectiveFrom ? <span className="text-[11px] text-slate-400">efektif {tanggal(s.effectiveFrom)}</span> : null}
                          {s.supersededBy ? <span className="text-[11px] text-slate-400">digantikan oleh {s.supersededBy}</span> : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{s.summary}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">pemilik proses: {s.ownerRole ?? "—"} · dibuat {tanggal(s.createdAt)}</p>
                      </div>
                      <div className="flex gap-2">
                        {s.status === "draft" ? (
                          <form action={setujuiSop}>
                            <input type="hidden" name="sopId" value={s.id} />
                            <button type="submit" className="btn-emerald btn-sm">Efektifkan</button>
                          </form>
                        ) : null}
                        {s.status === "efektif" ? (
                          <form action={cabutSop}>
                            <input type="hidden" name="sopId" value={s.id} />
                            <button type="submit" className="btn-ghost btn-sm">Cabut</button>
                          </form>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>

        <div>
          <Card>
            <CardHeader title="Daftarkan SOP / revisi baru" desc="Revisi = baris baru berversi. Versi efektif lama otomatis dicabut saat yang baru disetujui." />
            <form action={tambahSop} className="grid gap-3 px-5 py-4">
              <div><label className="label" htmlFor="sop-code">Kode</label><input id="sop-code" name="code" className="input" placeholder="cth. SOP-DEP-01" /></div>
              <div><label className="label" htmlFor="sop-title">Judul</label><input id="sop-title" name="title" className="input" placeholder="cth. Prosedur gate keberangkatan H-7" /></div>
              <div><label className="label" htmlFor="sop-ver">Versi</label><input id="sop-ver" name="version" className="input" defaultValue="v1.0" /></div>
              <div>
                <label className="label" htmlFor="sop-owner">Pemilik proses</label>
                <select id="sop-owner" name="ownerRole" className="input">
                  {["DIREKTUR", "OPERASIONAL", "FINANCE", "KEPATUHAN", "SALES"].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div><label className="label" htmlFor="sop-sum">Ringkasan isi</label><textarea id="sop-sum" name="summary" rows={4} className="input" placeholder="Langkah kunci, pemilik, dan bukti yang wajib dihasilkan" /></div>
              <button type="submit" className="btn-primary btn-sm">Simpan sebagai draft</button>
            </form>
          </Card>
        </div>
      </div>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: transisi dijaga state machine (draft → efektif → dicabut), efektif baru otomatis mencabut versi
        efektif lama dengan kode sama, dan setiap perubahan masuk audit trail. SOP di sini adalah SIPD tenant — dokumen
        12 dokumen dasar proyek MHUTU tersedia terpisah di <code className="font-mono">docs/project/</code>.
      </p>
    </>
  );
}
