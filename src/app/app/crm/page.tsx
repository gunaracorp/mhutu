// Batch 9 (ADR-042) — CRM full power: aktivitas terpadu, Contact 360,
// win/loss per sumber, aging pipeline, referral. Deterministik.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { rupiah, tanggal, persen } from "@/lib/format";
import { winLossPerSumber, leadStagnan } from "@/lib/erp9";
import { buatAktivitas, selesaikanAktivitas, tandaiRujukan } from "./actions";

export const metadata = { title: "CRM — Aktivitas & 360" };

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; kontak?: string }>;
}) {
  const user = await requireUser("crm");
  const { err, kontak } = await searchParams;
  const hariIni = new Date();

  const leads = await db.lead.findMany({
    where: { tenantId: user.tenantId },
    include: { referredByAgent: { select: { code: true, displayName: true } } },
    orderBy: { updatedAt: "desc" },
  });
  const agents = await db.agent.findMany({ where: { tenantId: user.tenantId }, orderBy: { code: "asc" } });

  const aktivitas = await db.crmActivity.findMany({
    where: { tenantId: user.tenantId },
    include: { lead: { select: { name: true } } },
    orderBy: [{ done: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
    take: 40,
  });

  // Contact 360 — satu kontak (lead) dilihat menyeluruh: booking, receipt, kasus, aktivitas.
  let lead360: typeof leads[number] | null = null;
  let booking360: { code: string; status: string; netAmount: number }[] = [];
  let receipt360: { number: string; amount: number; receivedAt: Date; status: string }[] = [];
  let kasus360: { number: string; title: string; status: string }[] = [];
  let aktivitas360: { id: number; subject: string; kind: string; done: boolean; outcome: string | null }[] = [];

  if (kontak) {
    const kandidat = leads.find((l) => l.publicId === kontak);
    if (kandidat) {
      lead360 = kandidat;
      const bookings = await db.booking.findMany({
        where: { tenantId: user.tenantId, leadId: kandidat.id },
        select: { code: true, status: true, netAmount: true },
        orderBy: { createdAt: "desc" },
      });
      booking360 = bookings;
      const receipts = await db.receipt.findMany({
        where: { tenantId: user.tenantId, booking: { leadId: kandidat.id } },
        select: { number: true, amount: true, receivedAt: true, verificationStatus: true },
        orderBy: { receivedAt: "desc" },
        take: 10,
      });
      receipt360 = receipts.map((r) => ({ number: r.number, amount: r.amount, receivedAt: r.receivedAt, status: r.verificationStatus }));
      const kasus = await db.caseFile.findMany({
        where: { tenantId: user.tenantId, refType: "Booking", refPublicId: { in: bookings.map((b) => b.code) } },
        select: { number: true, title: true, status: true },
        take: 10,
      });
      kasus360 = kasus;
      aktivitas360 = aktivitas.filter((a) => a.leadId === kandidat.id).map((a) => ({ id: a.id, subject: a.subject, kind: a.kind, done: a.done, outcome: a.outcome }));
    }
  }

  // Win/loss + aging pipeline (deterministik dari lib)
  const winLoss = winLossPerSumber(leads);
  const aktivitasTerbukaPerLead = new Map<number, number>();
  for (const a of aktivitas) {
    if (!a.done && a.leadId) aktivitasTerbukaPerLead.set(a.leadId, (aktivitasTerbukaPerLead.get(a.leadId) ?? 0) + 1);
  }
  const stagnan = leadStagnan(leads, aktivitasTerbukaPerLead, 14, hariIni);

  const terbuka = aktivitas.filter((a) => !a.done);
  const lewatDeadline = terbuka.filter((a) => a.dueAt && a.dueAt < hariIni);

  return (
    <>
      <PageHeader
        title="CRM — Aktivitas Terpadu & Contact 360"
        desc="Satu model aktivitas untuk follow-up lead, penagihan AR, dan kunjungan agen. Outcome wajib saat aktivitas selesai — tidak ada pekerjaan CRM yang menghilang tanpa hasil terdokumentasi. Win/loss per sumber dihitung deterministik."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "status_final" ? "Aktivitas sudah selesai." : err === "tidak_ditemukan" ? "Data tidak ditemukan pada tenant aktif (perlindungan IDOR)." : "Lengkapi isian (outcome wajib saat menyelesaikan aktivitas)."}
          </Alert>
        </div>
      ) : null}

      {/* Win/loss + pipeline stagnan */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Win / loss per sumber" desc="rate = konversi ÷ (konversi + hilang) — null bila belum ada keputusan (tanpa 0/0 palsu)." />
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead><tr><th>Sumber</th><th className="text-right">Konversi</th><th className="text-right">Hilang</th><th className="text-right">Berjalan</th><th className="text-right">Win rate</th></tr></thead>
              <tbody>
                {winLoss.map((w) => (
                  <tr key={w.source}>
                    <td className="text-sm font-semibold">{w.source}</td>
                    <td className="text-right text-sm text-emerald-700">{w.konversi}</td>
                    <td className="text-right text-sm text-rose-700">{w.hilang}</td>
                    <td className="text-right text-sm">{w.berjalan}</td>
                    <td className="text-right text-sm font-bold">{w.rate == null ? "—" : `${persen(w.konversi, w.konversi + w.hilang)}%`}</td>
                  </tr>
                ))}
                {winLoss.length === 0 ? <tr><td colSpan={5} className="text-center text-sm text-slate-500">Belum ada lead.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Pipeline stagnan" desc={`Lead aktif tanpa aktivitas terbuka & tak disentuh > 14 hari — ${stagnan.length} lead. Buka Contact 360 dan jadwalkan follow-up.`} />
          {stagnan.length === 0 ? (
            <div className="px-5 pb-5"><p className="text-sm text-slate-500">Tidak ada lead stagnan — semua aktif dalam 14 hari terakhir.</p></div>
          ) : (
            <ul className="px-5 pb-5 space-y-1.5">
              {stagnan.slice(0, 8).map((id) => {
                const l = leads.find((x) => x.id === id);
                if (!l) return null;
                return (
                  <li key={id} className="flex items-center justify-between text-xs">
                    <span><b>{l.name}</b> · {l.source} · terakhir {tanggal(l.updatedAt)}</span>
                    <Link href={`/app/crm?kontak=${l.publicId}`} className="font-bold text-navy-600 hover:underline">360 →</Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Buat aktivitas + daftar */}
      <Card className="mb-6">
        <CardHeader title={`Aktivitas (${terbuka.length} terbuka, ${lewatDeadline.length} lewat deadline)`} desc="Selesaikan dengan outcome wajib — audit trail mencatat hasilnya." />
        <form action={buatAktivitas} className="grid gap-3 border-t border-slate-100 px-5 py-4 sm:grid-cols-2 lg:grid-cols-5">
          <select name="leadId" className="input text-xs" required aria-label="Lead">
            {leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select name="kind" className="input text-xs" aria-label="Jenis aktivitas">
            <option value="telepon">Telepon</option>
            <option value="wa">WhatsApp</option>
            <option value="kunjungan">Kunjungan</option>
            <option value="email">Email</option>
            <option value="penagihan">Penagihan</option>
            <option value="lainnya">Lainnya</option>
          </select>
          <input name="subject" className="input text-xs" placeholder="Subjek *" required />
          <input name="dueAt" type="date" className="input text-xs" aria-label="Deadline" />
          <button type="submit" className="btn-primary btn-sm">Buat aktivitas</button>
        </form>
        <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
          <table className="table-base">
            <thead><tr><th>Aktivitas</th><th>Lead</th><th>Deadline</th><th>Pemilik</th><th>Status</th><th className="text-right">Selesaikan</th></tr></thead>
            <tbody>
              {aktivitas.slice(0, 25).map((a) => (
                <tr key={a.id} className={a.done ? "opacity-60" : ""}>
                  <td className="text-sm"><b>{a.subject}</b> <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">{a.kind}</span>{a.detail ? <p className="text-[11px] text-slate-400">{a.detail}</p> : null}{a.outcome ? <p className="text-[11px] text-emerald-700">Hasil: {a.outcome}</p> : null}</td>
                  <td className="text-xs text-slate-600">{a.lead?.name ?? a.refType ?? "—"}</td>
                  <td className="text-xs">{a.dueAt ? tanggal(a.dueAt) : "—"}</td>
                  <td className="text-xs text-slate-600">{a.ownerName}</td>
                  <td><Badge s={a.done ? "selesai" : a.dueAt && a.dueAt < hariIni ? "ditolak" : "terbuka"} /></td>
                  <td>
                    {a.done ? <span className="text-xs text-slate-400">selesai {tanggal(a.doneAt)}</span> : (
                      <form action={selesaikanAktivitas} className="flex items-center justify-end gap-1.5">
                        <input type="hidden" name="id" value={a.id} />
                        <input name="outcome" className="input !w-40 !px-2 !py-1 text-[11px]" placeholder="Hasil (wajib)" required aria-label={`Outcome ${a.subject}`} />
                        <button type="submit" className="btn-emerald btn-sm">Selesai</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {aktivitas.length === 0 ? <tr><td colSpan={6} className="text-center text-sm text-slate-500">Belum ada aktivitas.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Referral */}
      <Card className="mb-6">
        <CardHeader title="Rujukan (referral)" desc="Tandai perantara tiap lead — agen atau kontak lain. Dasar program reward ke depan (F031 lanjutan) dengan data nyata, bukan klaim." />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead><tr><th>Lead</th><th>Sumber</th><th>Rujukan saat ini</th><th className="text-right">Atur rujukan</th></tr></thead>
            <tbody>
              {leads.slice(0, 15).map((l) => (
                <tr key={l.id}>
                  <td className="text-sm font-semibold">{l.name}</td>
                  <td className="text-xs text-slate-600">{l.source}</td>
                  <td className="text-xs">{l.referredByAgent ? `${l.referredByAgent.code} — ${l.referredByAgent.displayName}` : l.referredByName ?? "—"}</td>
                  <td>
                    <form action={tandaiRujukan} className="flex items-center justify-end gap-1.5">
                      <input type="hidden" name="leadId" value={l.id} />
                      <select name="agentId" className="input !w-32 !px-1.5 !py-1 text-[11px]" aria-label={`Agen rujukan ${l.name}`}>
                        <option value="0">— tanpa agen —</option>
                        {agents.map((a) => <option key={a.id} value={a.id}>{a.code}</option>)}
                      </select>
                      <input name="referredByName" className="input !w-32 !px-2 !py-1 text-[11px]" placeholder="atau nama kontak" aria-label={`Nama perantara ${l.name}`} />
                      <button type="submit" className="btn-ghost btn-sm">Set</button>
                    </form>
                  </td>
                </tr>
              ))}
              {leads.length === 0 ? <tr><td colSpan={4} className="text-center text-sm text-slate-500">Belum ada lead.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Contact 360 */}
      <Card>
        <CardHeader title="Contact 360" desc="Pilih lead → lihat seluruh jejak: booking, pembayaran, kasus, aktivitas. Satu sumber data lintas modul (F001)." />
        <div className="flex flex-wrap gap-2 px-5 py-4">
          {leads.slice(0, 12).map((l) => (
            <Link key={l.id} href={`/app/crm?kontak=${l.publicId}`} className={`btn btn-sm ${kontak === l.publicId ? "bg-navy-900 text-white" : "btn-ghost"}`}>{l.name}</Link>
          ))}
          {leads.length === 0 ? <p className="text-sm text-slate-500">Belum ada lead.</p> : null}
        </div>
        {kontak && !lead360 ? (
          <div className="border-t border-slate-100 px-5 py-6"><EmptyState title="Kontak tidak ditemukan" desc="Parameter kontak tidak cocok dengan lead tenant ini." /></div>
        ) : null}
        {lead360 ? (
          <div className="border-t border-slate-100 px-5 py-5">
            <div className="mb-4 grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-[10px] font-bold uppercase text-slate-500">Booking</p><p className="text-lg font-extrabold text-navy-950">{booking360.length}</p><p className="text-[11px] text-slate-500">nilai {rupiah(booking360.reduce((s, b) => s + b.netAmount, 0))}</p></div>
              <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-[10px] font-bold uppercase text-slate-500">Pembayaran</p><p className="text-lg font-extrabold text-navy-950">{receipt360.length}</p><p className="text-[11px] text-slate-500">{rupiah(receipt360.reduce((s, r) => s + r.amount, 0))}</p></div>
              <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-[10px] font-bold uppercase text-slate-500">Kasus</p><p className="text-lg font-extrabold text-navy-950">{kasus360.length}</p></div>
              <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-[10px] font-bold uppercase text-slate-500">Aktivitas</p><p className="text-lg font-extrabold text-navy-950">{aktivitas360.length}</p><p className="text-[11px] text-slate-500">{aktivitas360.filter((a) => !a.done).length} terbuka</p></div>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Booking</p>
                {booking360.length === 0 ? <p className="text-xs text-slate-500">—</p> : booking360.map((b) => (
                  <p key={b.code} className="text-xs text-slate-600"><b className="font-mono">{b.code}</b> {b.status} · {rupiah(b.netAmount)}</p>
                ))}
                <p className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Pembayaran</p>
                {receipt360.length === 0 ? <p className="text-xs text-slate-500">—</p> : receipt360.map((r) => (
                  <p key={r.number} className="text-xs text-slate-600"><b className="font-mono">{r.number}</b> {rupiah(r.amount)} · {tanggal(r.receivedAt)} · {r.status}</p>
                ))}
              </div>
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Kasus terkait</p>
                {kasus360.length === 0 ? <p className="text-xs text-slate-500">—</p> : kasus360.map((k) => (
                  <p key={k.number} className="text-xs text-slate-600"><b className="font-mono">{k.number}</b> {k.title} · {k.status}</p>
                ))}
                <p className="mb-1 mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Aktivitas</p>
                {aktivitas360.length === 0 ? <p className="text-xs text-slate-500">—</p> : aktivitas360.map((a) => (
                  <p key={a.id} className="text-xs text-slate-600">{a.done ? "✓" : "○"} <b>{a.subject}</b> <span className="text-slate-400">({a.kind})</span>{a.outcome ? ` — ${a.outcome}` : ""}</p>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-042): aktivitas CRM adalah satu tabel untuk semua jenis kontak (telepon/WA/kunjungan/email/penagihan)
        dengan penutupan ber-outcome wajib — jejak kerja sales tidak bisa hilang. Win/loss, aging pipeline, dan Contact 360
        dihitung dari data nyata lintas modul tanpa input ganda.
      </p>
    </>
  );
}
