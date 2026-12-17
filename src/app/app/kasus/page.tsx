import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { label, CASE_TRANSITIONS } from "@/lib/state";
import { bukaKasus, tambahPembaruan, ubahStatusKasus } from "./actions";

export const metadata = { title: "Kasus" };

const TIPE = ["insiden", "komplain", "dokumen_darurat", "kehilangan", "dispute_vendor"];
const PRIORITAS = ["rendah", "sedang", "tinggi", "kritis"];

const ERR: Record<string, string> = {
  judul: "Judul kasus wajib diisi.",
  catatan: "Catatan pembaruan wajib diisi.",
  form: "Data tidak lengkap.",
  transisi: "Transisi status tidak sah (aturan state machine).",
  resolusi: "Penutupan kasus wajib menyertakan resolusi.",
};

export default async function KasusPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; f?: string }>;
}) {
  const user = await requireUser("kasus");
  const { err, f } = await searchParams;
  const filterAktif = f !== "semua";

  const cases = await db.caseFile.findMany({
    where: { tenantId: user.tenantId, ...(filterAktif ? { status: { in: ["terbuka", "ditangani", "eskalasi"] } } : {}) },
    include: { updates: { orderBy: { createdAt: "desc" }, take: 4 } },
    orderBy: [{ priority: "asc" }, { openedAt: "desc" }],
  });
  const totalTerbuka = await db.caseFile.count({ where: { tenantId: user.tenantId, status: { in: ["terbuka", "ditangani", "eskalasi"] } } });

  const URUT: Record<string, number> = { kritis: 0, tinggi: 1, sedang: 2, rendah: 3 };
  const sorted = [...cases].sort((a, b) => (URUT[a.priority] ?? 4) - (URUT[b.priority] ?? 4));

  return (
    <>
      <PageHeader
        title="Kasus & Bukti Penyelesaian"
        desc="Insiden, komplain, kehilangan, dan dispute pemasok = kasus dengan bukti, pelaku, waktu, dan status. Setiap pembaruan tersambung ke audit trail."
      />

      {err ? <div className="mb-5"><Alert kind="error">{ERR[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="mb-4 flex items-center gap-2 text-xs">
        <a href="/app/kasus" className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${filterAktif ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-600 ring-slate-200"}`}>
          Aktif ({totalTerbuka})
        </a>
        <a href="/app/kasus?f=semua" className={`rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${!filterAktif ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-600 ring-slate-200"}`}>
          Semua kasus
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {sorted.length === 0 ? (
            <Card><EmptyState title="Tidak ada kasus" desc="Semua beres — tidak ada insiden aktif." /></Card>
          ) : (
            sorted.map((k) => {
              const nexts = CASE_TRANSITIONS[k.status] ?? [];
              return (
                <Card key={k.id}>
                  <CardHeader
                    title={
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs">{k.number}</span>
                        <Badge s={k.priority} />
                        <Badge s={k.status} />
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{k.caseType}</span>
                      </span>
                    }
                    desc={`Dibuka ${tanggalWaktu(k.openedAt)} · pemilik: ${k.ownerRole ?? "—"}${k.refType ? ` · rujukan: ${k.refType}` : ""}`}
                  />
                  <div className="px-5 py-4">
                    <p className="text-sm font-bold text-navy-950">{k.title}</p>
                    {k.resolution ? (
                      <p className="mt-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">resolusi: {k.resolution}</p>
                    ) : null}

                    {/* Riwayat pembaruan (terbaru dulu) */}
                    <div className="mt-3 space-y-2">
                      {k.updates.map((u) => (
                        <div key={u.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                          <p className="text-slate-700">{u.note}</p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {u.actorName} ({u.actorRole}) · {tanggalWaktu(u.createdAt)}{u.evidenceNote ? ` · bukti: ${u.evidenceNote}` : ""}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Tambah pembaruan */}
                    {k.status !== "ditutup" ? (
                      <form action={tambahPembaruan} className="mt-3 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="caseId" value={k.id} />
                        <input name="note" className="input !w-auto flex-1 !py-1.5 text-xs" placeholder="pembaruan penanganan…" aria-label={`Pembaruan kasus ${k.number}`} />
                        <input name="evidenceNote" className="input !w-48 !py-1.5 text-xs" placeholder="bukti (opsional)" aria-label="Bukti pembaruan" />
                        <button type="submit" className="btn-sm btn-ghost">Catat</button>
                      </form>
                    ) : null}

                    {/* Transisi status */}
                    {nexts.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {nexts.map((n) => (
                          <form key={n} action={ubahStatusKasus} className="flex items-center gap-1.5">
                            <input type="hidden" name="caseId" value={k.id} />
                            <input type="hidden" name="next" value={n} />
                            {n === "ditutup" ? (
                              <input name="resolution" className="input !w-56 !py-1.5 text-xs" placeholder="resolusi wajib" aria-label="Resolusi penutupan" />
                            ) : null}
                            <button type="submit" className={`btn-sm ${n === "selesai" || n === "ditutup" ? "btn-emerald" : n === "eskalasi" ? "btn-rose" : "btn-ghost"}`}>
                              → {label(n)}
                            </button>
                          </form>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        {/* Buka kasus baru */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Buka kasus baru" desc="Kasus kritis/tinggi muncul paling atas dan masuk notifikasi peran." />
            <form action={bukaKasus} className="space-y-3 px-5 py-4">
              <div><label className="label" htmlFor="title">Judul</label><input id="title" name="title" className="input" placeholder="cth. Koper jamaah tertukar di bus" /></div>
              <div><label className="label" htmlFor="caseType">Tipe</label><select id="caseType" name="caseType" className="input">{TIPE.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}</select></div>
              <div><label className="label" htmlFor="priority">Prioritas</label><select id="priority" name="priority" className="input" defaultValue="sedang">{PRIORITAS.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select></div>
              <div><label className="label" htmlFor="ownerRole">Pemilik</label>
                <select id="ownerRole" name="ownerRole" className="input" defaultValue={user.role}>
                  {["DIREKTUR", "FINANCE", "SALES", "OPERASIONAL", "KEPATUHAN"].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div><label className="label" htmlFor="evidenceNote">Bukti awal (opsional)</label><input id="evidenceNote" name="evidenceNote" className="input" placeholder="cth. foto laporan bus" /></div>
              <button type="submit" className="btn-primary btn-sm w-full">Buka kasus</button>
            </form>
          </Card>

          <Card>
            <CardHeader title="Prinsip kasus" desc="Yang sistem ini jamin dan tidak jamin" />
            <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-slate-600">
              <li>• Bukti, pelaku, waktu, dan status tersimpan — tidak ada penyelesaian tanpa jejak.</li>
              <li>• Penutupan wajib resolusi; transisi di luar state machine ditolak.</li>
              <li>• Sistem tidak mengambil keputusan ganti rugi — keputusan tetap manusia berwenang.</li>
              <li>• Kasus keamanan data ditangani per playbook insiden (docs/security).</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
