import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Alert, Badge, Card, CardHeader, EmptyState, Icon, PageHeader } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { tanggal } from "@/lib/format";
import { label } from "@/lib/state";
import { AUDIENS_LABEL } from "@/lib/broadcast";
import { batalkanBroadcast, buatBroadcast, kirimBroadcast, tandaiDibaca, tandaiSemuaDibaca } from "./actions";

export const metadata = { title: "Notifikasi" };

const SEVERITY: Record<string, { dot: string; ring: string; label: string }> = {
  info: { dot: "bg-sky-500", ring: "ring-sky-200", label: "Info" },
  warning: { dot: "bg-amber-500", ring: "ring-amber-200", label: "Peringatan" },
  danger: { dot: "bg-rose-500", ring: "ring-rose-200", label: "Kritis" },
};

export default async function NotifikasiPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("notifikasi");
  const { err } = await searchParams;

  const [items, broadcasts, departures] = await Promise.all([
    db.notification.findMany({
      where: { tenantId: user.tenantId, OR: [{ role: null }, { role: user.role }] },
      orderBy: { createdAt: "desc" },
    }),
    db.broadcastMessage.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { createdAt: "desc" },
    }),
    db.departure.findMany({
      where: { tenantId: user.tenantId, status: { in: ["open", "closed", "departed"] } },
      include: { package: true },
      orderBy: { departureDate: "asc" },
    }),
  ]);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <>
      <PageHeader
        title="Notifikasi"
        desc="Pusat notifikasi in-app (scaffold P19) — peringatan eksepsi, jatuh tempo izin & invoice, serta kesiapan keberangkatan, difilter per peran."
        action={
          unread > 0 ? (
            <form action={tandaiSemuaDibaca}>
              <button type="submit" className="btn-ghost btn-sm">Tandai semua dibaca ({unread})</button>
            </form>
          ) : undefined
        }
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">{
          err === "bcast_isi" ? "Lengkapi judul, isi, dan audiens broadcast." :
          err === "bcast_status" ? "Transisi broadcast tidak sah menurut state machine." :
          err === "bcast_nihil" ? "Tidak ada penerima yang lolos consent/suppression — tidak ada yang dikirim." :
          "Permintaan tidak sah."
        }</Alert></div>
      ) : null}

      {/* ===== Batch 5 — F019/F045 Broadcast patuh-consent ===== */}
      <Card className="mb-6">
        <CardHeader
          title="Broadcast patuh-consent (F019/F045)"
          desc="Audiens dihitung deterministik saat kirim: hanya consent pemasaran aktif, bukan suppressed, punya kontak. Tanpa consent = dihitung sebagai tertahan, bukan dikirim diam-diam."
        />
        <form action={buatBroadcast} className="grid gap-3 border-b border-slate-100 px-5 py-4 sm:grid-cols-2">
          <input name="title" className="input sm:col-span-2" placeholder="Judul broadcast cth. Promo Umrah Ramadan 2027" />
          <textarea name="body" rows={2} className="input sm:col-span-2" placeholder="Isi pesan singkat" />
          <select name="channel" className="input">
            <option value="inapp">In-app (aktif)</option>
            <option value="wa_stub">WhatsApp (stub — adapter Fase 20)</option>
            <option value="email_stub">Email (stub — adapter Fase 20)</option>
          </select>
          <select name="audience" className="input">
            {Object.entries(AUDIENS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select name="audienceRefId" className="input">
            <option value="">— tanpa keberangkatan —</option>
            {departures.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.package.name}</option>)}
          </select>
          <input name="scheduledFor" type="datetime-local" className="input" />
          <div className="sm:col-span-2"><button type="submit" className="btn-primary btn-sm">Simpan broadcast</button></div>
        </form>
        {broadcasts.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Belum ada broadcast.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {broadcasts.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-navy-950">{b.title}</p>
                    <Badge s={b.status} />
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{b.channel}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-500">{AUDIENS_LABEL[b.audience] ?? b.audience}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{b.body}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {b.scheduledFor ? `jadwal ${tanggal(b.scheduledFor)} ` : ""}{b.sentAt ? `terkirim ${tanggal(b.sentAt)} oleh ${b.sentBy}` : ""}
                    {b.recipientCount > 0 ? ` · ${b.recipientCount} penerima · ${b.suppressedCount} ditahan consent` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  {b.status === "draf" || b.status === "terjadwal" ? (
                    <>
                      <form action={kirimBroadcast}>
                        <input type="hidden" name="broadcastId" value={b.id} />
                        <button type="submit" className="btn-emerald btn-sm">Kirim</button>
                      </form>
                      <form action={batalkanBroadcast}>
                        <input type="hidden" name="broadcastId" value={b.id} />
                        <button type="submit" className="btn-ghost btn-sm">Batalkan</button>
                      </form>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {items.length === 0 ? (
        <Card><EmptyState title="Tidak ada notifikasi" desc="Notifikasi muncul otomatis dari event domain (eksepsi rekonsiliasi, jatuh tempo, dsb)." /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const sev = SEVERITY[n.severity] ?? SEVERITY.info;
            return (
              <Card key={n.id} className={n.readAt ? "opacity-70" : "ring-1 " + sev.ring}>
                <div className="flex items-start gap-3.5 px-5 py-4">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.readAt ? "bg-slate-300" : sev.dot}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-navy-950">{n.title}</p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{sev.label}</span>
                      {!n.readAt ? <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gold-700">Baru</span> : null}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.body}</p>
                    <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {tanggalWaktu(n.createdAt)} · kanal {n.channel}{n.role ? ` · untuk ${n.role}` : " · untuk semua peran"}
                    </p>
                  </div>
                  {!n.readAt ? (
                    <form action={tandaiDibaca} className="shrink-0">
                      <input type="hidden" name="id" value={n.id} />
                      <button type="submit" className="btn-ghost btn-sm">Tandai dibaca</button>
                    </form>
                  ) : (
                    <Icon name="cek" className="h-5 w-5 shrink-0 text-emerald-500" />
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Pada produksi, notifikasi in-app ini mengambil sumber dari <b>transactional outbox</b> (sudah aktif di Batch 1) lalu
        didistribusikan ke adapter email/WhatsApp sesuai preferensi pengguna — tanpa mengirim data sensitif di isi pesan.
      </p>
    </>
  );
}
