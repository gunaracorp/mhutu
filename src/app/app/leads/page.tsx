import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, Icon } from "@/components/ui";
import { tanggal } from "@/lib/format";
import { LEAD_TRANSITIONS, label } from "@/lib/state";
import { skorLead, kelasSkor } from "@/lib/skor";
import { buatLead, ubahStatusLead, hapusFollowUp } from "./actions";

export const metadata = { title: "CRM — Leads" };

const SUMBER = ["WhatsApp", "Instagram", "Referral", "Pameran", "Google", "Walk-in"];
const TAHAPAN = ["baru", "dihubungi", "kualifikasi", "konversi", "hilang"] as const;

const AKSI_LABEL: Record<string, { nama: string; kelas: string }> = {
  dihubungi: { nama: "Tandai Dihubungi", kelas: "btn-ghost btn-sm" },
  kualifikasi: { nama: "Lolos Kualifikasi", kelas: "btn-ghost btn-sm" },
  konversi: { nama: "Konversi ke Jamaah", kelas: "btn-emerald btn-sm" },
  hilang: { nama: "Tandai Hilang", kelas: "btn-danger btn-sm" },
};

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; status?: string }>;
}) {
  const user = await requireUser("leads");
  const { err, status } = await searchParams;

  const leads = await db.lead.findMany({
    where: { tenantId: user.tenantId, ...(status ? { status } : {}) },
    include: { assignedUser: true, convertedPilgrim: true, bookings: { select: { id: true } } },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
  });

  const stageCounts = await Promise.all(
    TAHAPAN.map(async (s) => ({ s, n: await db.lead.count({ where: { tenantId: user.tenantId, status: s } }) }))
  );

  return (
    <>
      <PageHeader
        title="CRM — Pipeline Lead"
        desc="Prospek dikelola melalui transisi state yang sah. Setiap perubahan status dicatat di audit trail."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "transisi"
              ? "Transisi status tidak sah — perubahan ditolak oleh state machine di server."
              : err === "tidak_ditemukan"
              ? "Lead tidak ditemukan pada tenant aktif (perlindungan IDOR aktif)."
              : "Isi nama lead terlebih dahulu."}
          </Alert>
        </div>
      ) : null}

      {/* Filter tahapan */}
      <div className="mb-5 flex flex-wrap gap-2">
        <Link href="/app/leads" className={`btn btn-sm ${!status ? "bg-navy-900 text-white" : "btn-ghost"}`}>
          Semua
        </Link>
        {stageCounts.map(({ s, n }) => (
          <Link
            key={s}
            href={`/app/leads?status=${s}`}
            className={`btn btn-sm ${status === s ? "bg-navy-900 text-white" : "btn-ghost"}`}
          >
            {label(s)} <span className="ml-1 rounded-full bg-black/10 px-1.5 text-[10px]">{n}</span>
          </Link>
        ))}
      </div>

      {/* Form lead baru */}
      <details className="card mb-5 overflow-hidden" open={false}>
        <summary className="cursor-pointer select-none px-5 py-4 text-sm font-bold text-navy-900 hover:bg-slate-50">
          + Tambah lead baru
        </summary>
        <form action={buatLead} className="grid gap-4 border-t border-slate-100 px-5 py-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="lead-name">Nama prospek *</label>
            <input id="lead-name" name="name" className="input" placeholder="cth. Hendra Gunawan" required />
          </div>
          <div>
            <label className="label" htmlFor="lead-phone">Telepon (WhatsApp)</label>
            <input id="lead-phone" name="phone" className="input" placeholder="+62 8xx-xxxx-xxxx" />
          </div>
          <div>
            <label className="label" htmlFor="lead-email">Email</label>
            <input id="lead-email" name="email" type="email" className="input" placeholder="nama@contoh.id" />
          </div>
          <div>
            <label className="label" htmlFor="lead-source">Sumber</label>
            <select id="lead-source" name="source" className="input">
              {SUMBER.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="lead-follow">Jadwal follow-up</label>
            <input id="lead-follow" name="nextFollowUp" type="date" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="lead-notes">Catatan awal</label>
            <input id="lead-notes" name="notes" className="input" placeholder="Konteks percakapan pertama" />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" className="btn-primary">Simpan lead</button>
            <p className="mt-2 text-xs text-slate-500">
              Lead otomatis ditugaskan kepada Anda. Event <span className="font-mono">LeadCreated</span> masuk ke outbox dan audit trail.
            </p>
          </div>
        </form>
      </details>

      {/* Daftar lead */}
      <Card>
        <CardHeader
          title={`Daftar lead ${status ? `— tahap ${label(status)}` : ""}`}
          desc={`${leads.length} lead pada tenant ${user.tenantName}`}
        />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr>
                <th>Prospek</th>
                <th>Skor (explainable)</th>
                <th>Sumber</th>
                <th>Pemilik</th>
                <th>Follow-up</th>
                <th>Status</th>
                <th className="text-right">Aksi transisi</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => {
                const tujuan = LEAD_TRANSITIONS[l.status] ?? [];
                return (
                  <tr key={l.id}>
                    <td>
                      <p className="font-bold text-navy-950">{l.name}</p>
                      <p className="text-xs text-slate-500">{l.phone ?? "—"} {l.email ? `· ${l.email}` : ""}</p>
                      {l.notes ? <p className="mt-1 max-w-sm text-[11px] italic text-slate-400">{l.notes}</p> : null}
                    </td>
                    <td>
                      {(() => {
                        const { skor, faktor } = skorLead(l, new Date());
                        const { kelas, tone } = kelasSkor(skor);
                        return (
                          <details>
                            <summary className="cursor-pointer list-none">
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${tone}`}>
                                {skor} · {kelas}
                              </span>
                              <span className="ml-1 text-[10px] font-semibold text-slate-400">faktor?</span>
                            </summary>
                            <div className="mt-1 w-56 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                              {faktor.map((f) => (
                                <p key={f.nama} className="text-[10px] text-slate-600">
                                  <b>{f.nama}</b> +{f.poin} — {f.detail}
                                </p>
                              ))}
                            </div>
                          </details>
                        );
                      })()}
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <Icon name="wa" className="h-3.5 w-3.5 text-emerald-600" />
                        {l.source}
                      </span>
                    </td>
                    <td className="text-xs text-slate-600">{l.assignedUser?.name ?? "—"}</td>
                    <td>
                      {l.nextFollowUpAt ? (
                        <form action={hapusFollowUp} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={l.id} />
                          <span className={`text-xs font-semibold ${new Date(l.nextFollowUpAt) < new Date() ? "text-rose-600" : "text-slate-600"}`}>
                            {tanggal(l.nextFollowUpAt)}
                          </span>
                          <input name="nextFollowUp" type="date" className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px]" defaultValue={l.nextFollowUpAt.toISOString().slice(0, 10)} aria-label={`Ubah jadwal follow-up ${l.name}`} />
                          <button type="submit" className="text-[11px] font-bold text-navy-600 hover:underline">Set</button>
                        </form>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td>
                      <Badge s={l.status} />
                      {l.status === "konversi" && l.convertedPilgrim ? (
                        <Link href={`/app/jamaah/${l.convertedPilgrim.id}`} className="mt-1 block text-[11px] font-semibold text-navy-600 hover:underline">
                          → Profil jamaah #{l.convertedPilgrim.id}
                        </Link>
                      ) : null}
                    </td>
                    <td>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {tujuan.map((t) => (
                          <form key={t} action={ubahStatusLead}>
                            <input type="hidden" name="id" value={l.id} />
                            <input type="hidden" name="next" value={t} />
                            <button type="submit" className={AKSI_LABEL[t]?.kelas ?? "btn-ghost btn-sm"}>
                              {AKSI_LABEL[t]?.nama ?? t}
                            </button>
                          </form>
                        ))}
                        {tujuan.length === 0 ? <span className="text-[11px] text-slate-400">Status final</span> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain: konversi lead membuat <b>satu profil jamaah</b> lengkap dengan checklist dokumen
        (paspor, foto, KTP, kartu vaksin, buku manasik) dan catatan consent awal — menghindari input ganda
        antar divisi. Komisi agen hanya dihitung dari booking yang dibayar, bukan dari rekrutmen.
      </p>
    </>
  );
}
