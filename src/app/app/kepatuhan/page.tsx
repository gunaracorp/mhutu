import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal, hariLagi } from "@/lib/format";
import { label } from "@/lib/state";
import { statusEfektif, labelJurisdiksi, labelKategori, DAMPAK_KATEGORI } from "@/lib/kebijakan";
import { ubahTugasKepatuhan, tambahTugasKepatuhan, tambahKebijakan, tandaiReviewKebijakan } from "./actions";

export const metadata = { title: "Kepatuhan" };

const KATEGORI = ["legal", "laporan", "privasi", "operasional"];

export default async function KepatuhanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("kepatuhan");
  const { err } = await searchParams;

  const [licenses, items, jumlahDokumenVerified, policies] = await Promise.all([
    db.license.findMany({ where: { tenantId: user.tenantId }, orderBy: { expiresAt: "asc" } }),
    db.complianceItem.findMany({ where: { tenantId: user.tenantId }, orderBy: [{ status: "asc" }, { dueDate: "asc" }] }),
    db.documentItem.count({ where: { pilgrim: { tenantId: user.tenantId }, status: "terverifikasi" } }),
    db.policyItem.findMany({ where: { tenantId: user.tenantId }, orderBy: [{ status: "asc" }, { nextReviewAt: "asc" }] }),
  ]);
  const today = new Date();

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
          {/* ENGINE 5.1 — Registry kebijakan berversi */}
          <Card>
            <CardHeader
              title="Registry kebijakan berversi (Policy Engine)"
              desc="Aturan tersimpan dengan sumber, yurisdiksi, tanggal efektif, dan jadwal review — modul lain merujuk versi kebijakan, bukan teks yang dikeraskan di kode."
            />
            {policies.length === 0 ? (
              <EmptyState title="Belum ada kebijakan terdaftar" />
            ) : (
              <div className="divide-y divide-slate-100">
                {policies.map((p) => {
                  const ef = statusEfektif(p, today);
                  const reviewHari = p.nextReviewAt ? hariLagi(p.nextReviewAt) : null;
                  return (
                    <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-navy-900">{p.code}</span>
                          <Badge s={ef.code} />
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{labelJurisdiksi(p.jurisdiction)}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{labelKategori(p.category)}</span>
                          <span className="text-[10px] font-semibold text-slate-400">{p.version}</span>
                        </div>
                        <p className="mt-1 text-sm font-bold text-navy-950">{p.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          penerbit: {p.issuer} · efektif {tanggal(p.effectiveFrom)}{p.effectiveUntil ? ` s.d. ${tanggal(p.effectiveUntil)}` : ""}
                          {reviewHari !== null ? ` · review ${reviewHari <= 0 ? "JATUH TEMPO" : `${reviewHari} hari lagi`}` : ""}
                        </p>
                        {p.sourceUrl ? (
                          <a href={p.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-0.5 inline-block text-[11px] font-semibold text-sky-700 underline decoration-sky-300 hover:text-sky-900">
                            sumber {p.sourceVerifiedAt ? `(diverifikasi ${tanggal(p.sourceVerifiedAt)})` : "(belum diverifikasi)"}
                          </a>
                        ) : (
                          <p className="mt-0.5 text-[11px] italic text-amber-600">sumber resmi belum ditautkan — wajib dilengkapi sebelum dipakai sebagai rujukan</p>
                        )}
                        {p.impactSummary ? <p className="mt-1 text-[11px] text-slate-500">dampak bila berubah: {p.impactSummary}</p> : null}
                      </div>
                      <form action={tandaiReviewKebijakan}>
                        <input type="hidden" name="policyId" value={p.id} />
                        <button type="submit" className="btn-sm btn-ghost">Tandai direview</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}
            <details className="border-t border-slate-100 bg-slate-50/50">
              <summary className="cursor-pointer px-5 py-3 text-xs font-bold text-navy-900">+ Daftarkan kebijakan baru</summary>
              <form action={tambahKebijakan} className="grid gap-3 px-5 py-4 sm:grid-cols-3">
                <div className="sm:col-span-3"><label className="label" htmlFor="p-title">Judul kebijakan</label><input id="p-title" name="title" className="input" placeholder="cth. Ketentuan masa berlaku paspor untuk keberangkatan Umrah" /></div>
                <div><label className="label" htmlFor="p-jur">Yurisdiksi</label><select id="p-jur" name="jurisdiction" className="input"><option value="id">Indonesia</option><option value="sa">Arab Saudi</option><option value="global">Global</option></select></div>
                <div><label className="label" htmlFor="p-cat">Kategori</label><select id="p-cat" name="category" className="input">{Object.keys(DAMPAK_KATEGORI).map((k) => <option key={k} value={k}>{labelKategori(k)}</option>)}</select></div>
                <div><label className="label" htmlFor="p-ver">Versi</label><input id="p-ver" name="version" className="input" defaultValue="v1.0" /></div>
                <div><label className="label" htmlFor="p-issuer">Penerbit</label><input id="p-issuer" name="issuer" className="input" placeholder="Instansi/penerbit resmi" /></div>
                <div className="sm:col-span-2"><label className="label" htmlFor="p-src">URL sumber resmi</label><input id="p-src" name="sourceUrl" className="input" placeholder="https://…" /></div>
                <div><label className="label" htmlFor="p-eff">Efektif mulai</label><input id="p-eff" name="effectiveFrom" type="date" className="input" /></div>
                <div className="sm:col-span-3"><label className="label" htmlFor="p-imp">Peta dampak (artefak apa saja yang tersentuh)</label><input id="p-imp" name="impactSummary" className="input" placeholder="cth. checklist paspor & gate H-7" /></div>
                <div className="sm:col-span-3"><button type="submit" className="btn-primary btn-sm">Daftarkan kebijakan</button></div>
              </form>
            </details>
          </Card>

          {/* Registry izin */}
          <Card className="mt-5">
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
              <div className="flex justify-between"><dt className="text-slate-500">Kebijakan berlaku</dt><dd className="font-bold">{policies.filter((p) => statusEfektif(p, today).code === "berlaku").length}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Kebijakan perlu review</dt><dd className="font-bold text-amber-600">{policies.filter((p) => statusEfektif(p, today).code === "perlu_review").length}</dd></div>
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
