import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal, hariLagi } from "@/lib/format";
import { label } from "@/lib/state";
import { ubahTugasKepatuhan, tambahTugasKepatuhan } from "./actions";

export const metadata = { title: "Kepatuhan" };

const KATEGORI = ["legal", "laporan", "privasi", "operasional"];

export default async function KepatuhanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("kepatuhan");
  const { err } = await searchParams;

  const [licenses, items, jumlahDokumenVerified] = await Promise.all([
    db.license.findMany({ where: { tenantId: user.tenantId }, orderBy: { expiresAt: "asc" } }),
    db.complianceItem.findMany({ where: { tenantId: user.tenantId }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] }),
    db.documentItem.count({ where: { pilgrim: { tenantId: user.tenantId }, status: "terverifikasi" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Kepatuhan & Kesiapan Audit"
        desc="Registry izin, kalender masa berlaku, dan tugas kepatuhan. Sistem membantu menyiapkan bukti — status kepatuhan final tetap ditetapkan manusia berwenang."
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">{err === "judul" ? "Isi judul tugas." : "Permintaan tidak sah."}</Alert></div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Registry izin */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title="Registry izin & akreditasi"
              desc="Data demo — nomor izin bersifat simulasi. Pengingat default: 14 hari sebelum jatuh tempo (dapat dikonfigurasi)."
            />
            {licenses.length === 0 ? (
              <EmptyState title="Belum ada izin terdaftar" />
            ) : (
              <div className="divide-y divide-slate-100">
                {licenses.map((l) => {
                  const hari = hariLagi(l.expiresAt);
                  const kritis = hari !== null && hari <= 60;
                  return (
                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-navy-950">{l.licenseType}</p>
                          <Badge s={l.status} />
                          {kritis && hari !== null && hari > 0 ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
                              jatuh tempo {hari} hari
                            </span>
                          ) : null}
                          {hari !== null && hari <= 0 ? (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-inset ring-rose-200">
                              kedaluwarsa
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          <span className="font-mono">{l.licenseNumber}</span> · {l.issuedBy} · berlaku s.d. {tanggal(l.expiresAt, true)}
                        </p>
                        {l.evidenceNote ? <p className="mt-1 text-[11px] italic text-slate-400">{l.evidenceNote}</p> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Tugas kepatuhan */}
          <Card className="mt-5">
            <CardHeader title="Tugas kepatuhan" desc="Checklist dengan pemilik dan tenggat — bukti penyelesaian tercatat di audit trail." />
            <div className="divide-y divide-slate-100">
              {items.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-bold ${i.status === "selesai" ? "text-slate-400 line-through" : "text-navy-950"}`}>{i.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold uppercase text-slate-500">{i.category}</span>
                      {" · "}pemilik: {i.ownerRole ?? "—"}
                      {i.dueDate ? ` · tenggat ${tanggal(i.dueDate)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge s={i.status} />
                    <form action={ubahTugasKepatuhan}>
                      <input type="hidden" name="itemId" value={i.id} />
                      <input type="hidden" name="next" value={i.status === "selesai" ? "terbuka" : "selesai"} />
                      <button type="submit" className={`btn-sm ${i.status === "selesai" ? "btn-ghost" : "btn-emerald"}`}>
                        {i.status === "selesai" ? "Buka ulang" : "Tandai selesai"}
                      </button>
                    </form>
                  </div>
                </div>
              ))}
              {items.length === 0 ? <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada tugas.</p> : null}
            </div>
            <form action={tambahTugasKepatuhan} className="grid gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="title">Tugas baru</label>
                <input id="title" name="title" className="input" placeholder="cth. Perpanjangan izin PIHK" />
              </div>
              <div>
                <label className="label" htmlFor="category">Kategori</label>
                <select id="category" name="category" className="input">
                  {KATEGORI.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="dueDate">Tenggat</label>
                <input id="dueDate" name="dueDate" type="date" className="input" />
              </div>
              <div className="sm:col-span-4">
                <button type="submit" className="btn-primary btn-sm">Tambah tugas</button>
              </div>
            </form>
          </Card>
        </div>

        {/* Audit readiness pack */}
        <div className="space-y-5">
          <Card>
            <CardHeader title="Kesiapan audit (ringkasan)" desc="Pandangan cepat untuk menyusun paket bukti audit." />
            <dl className="space-y-3 px-5 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Izin aktif</dt><dd className="font-bold">{licenses.filter((l) => l.status === "aktif").length}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Izin kritis (≤60 hari)</dt><dd className="font-bold text-amber-600">{licenses.filter((l) => { const h = hariLagi(l.expiresAt); return h !== null && h <= 60; }).length}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Tugas terbuka</dt><dd className="font-bold">{items.filter((i) => i.status === "terbuka").length}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Tugas selesai</dt><dd className="font-bold text-emerald-600">{items.filter((i) => i.status === "selesai").length}</dd></div>
              <div className="flex justify-between border-t border-slate-100 pt-3"><dt className="text-slate-500">Dokumen jamaah terverifikasi</dt><dd className="font-bold">{jumlahDokumenVerified}</dd></div>
            </dl>
            <div className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
              Ekspor paket audit (PDF/ZIP) dijadwalkan pada Fase 2 — keluaran akan mencatat peminta, filter, dan waktu ekspor di audit trail.
            </div>
          </Card>

          <Card>
            <CardHeader title="Batas kepatuhan" desc="Yang sistem ini tidak lakukan" />
            <ul className="space-y-2 px-5 py-4 text-xs leading-relaxed text-slate-600">
              <li>• Tidak menyatakan travel &ldquo;patuh&rdquo; hanya karena checklist selesai.</li>
              <li>• Tidak mengirim laporan regulator tanpa mandat tertulis.</li>
              <li>• Tidak menggantikan penilaian penasihat hukum / compliance officer.</li>
              <li>• Setiap aturan regulasi disimpan dengan sumber, yurisdiksi, dan tanggal efektif — bukan dikeraskan dalam kode.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
