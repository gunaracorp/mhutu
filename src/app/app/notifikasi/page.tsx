import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, EmptyState, Icon } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { tandaiDibaca, tandaiSemuaDibaca } from "./actions";

export const metadata = { title: "Notifikasi" };

const SEVERITY: Record<string, { dot: string; ring: string; label: string }> = {
  info: { dot: "bg-sky-500", ring: "ring-sky-200", label: "Info" },
  warning: { dot: "bg-amber-500", ring: "ring-amber-200", label: "Peringatan" },
  danger: { dot: "bg-rose-500", ring: "ring-rose-200", label: "Kritis" },
};

export default async function NotifikasiPage() {
  const user = await requireUser("notifikasi");

  const items = await db.notification.findMany({
    where: { tenantId: user.tenantId, OR: [{ role: null }, { role: user.role }] },
    orderBy: { createdAt: "desc" },
  });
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
