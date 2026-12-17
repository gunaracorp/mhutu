import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, EmptyState } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { label } from "@/lib/state";

export const metadata = { title: "Audit & Outbox" };

const WAKTU_KATEGORI: Record<string, { label: string; tone: string }> = {
  BOOKING_CREATED: { label: "Booking dibuat", tone: "bg-navy-100 text-navy-800" },
  BOOKING_CONFIRMED: { label: "Booking dikonfirmasi", tone: "bg-emerald-100 text-emerald-800" },
  BOOKING_CANCELLED: { label: "Booking dibatalkan", tone: "bg-rose-100 text-rose-700" },
  BOOKING_COMPLETED: { label: "Booking selesai", tone: "bg-emerald-100 text-emerald-800" },
  INVOICE_ISSUED: { label: "Invoice diterbitkan", tone: "bg-sky-100 text-sky-800" },
  INVOICE_VOIDED: { label: "Invoice di-void", tone: "bg-slate-200 text-slate-700" },
  PAYMENT_RECORDED: { label: "Pembayaran dicatat", tone: "bg-amber-100 text-amber-800" },
  PAYMENT_RECONCILED: { label: "Rekonsiliasi cocok", tone: "bg-emerald-100 text-emerald-800" },
  PAYMENT_EXCEPTION: { label: "Eksepsi pembayaran", tone: "bg-rose-100 text-rose-700" },
  RECEIPT_REVERSED: { label: "Reversal pembayaran", tone: "bg-rose-100 text-rose-700" },
  DOCUMENT_VERIFIED: { label: "Dokumen diverifikasi", tone: "bg-emerald-100 text-emerald-800" },
  DOCUMENT_SUBMITTED: { label: "Dokumen diajukan", tone: "bg-amber-100 text-amber-800" },
  READINESS_UPDATED: { label: "Readiness diperbarui", tone: "bg-violet-100 text-violet-800" },
  DEPARTURE_STATUS_CHANGED: { label: "Status keberangkatan", tone: "bg-violet-100 text-violet-800" },
  LEAD_CREATED: { label: "Lead dibuat", tone: "bg-navy-100 text-navy-800" },
  LEAD_STATUS_CHANGED: { label: "Status lead", tone: "bg-sky-100 text-sky-800" },
  LEAD_CONVERTED: { label: "Lead dikonversi", tone: "bg-emerald-100 text-emerald-800" },
  LICENSE_REVIEWED: { label: "Izin ditinjau", tone: "bg-gold-100 text-gold-700" },
  COMPLIANCE_TASK_DONE: { label: "Tugas kepatuhan selesai", tone: "bg-emerald-100 text-emerald-800" },
  DEMO_LOGIN: { label: "Login demo", tone: "bg-slate-200 text-slate-700" },
};

export default async function AuditPage() {
  const user = await requireUser("audit");

  const [audits, outbox] = await Promise.all([
    db.auditEvent.findMany({ where: { tenantId: user.tenantId }, orderBy: { occurredAt: "desc" }, take: 60 }),
    db.outboxEvent.findMany({ where: { tenantId: user.tenantId }, orderBy: { id: "desc" }, take: 30 }),
  ]);

  return (
    <>
      <PageHeader
        title="Audit Trail & Outbox"
        desc="Append-only: catatan audit tidak dapat diubah atau dihapus dari aplikasi. Runtime database produksi hanya diberi hak INSERT/SELECT pada tabel audit."
      />

      <Card>
        <CardHeader title={`Event audit (${audits.length} terakhir)`} desc="Siapa, kapan, apa, dan konteks — dengan correlation id per aksi." />
        {audits.length === 0 ? (
          <EmptyState title="Belum ada event audit" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Ringkasan</th><th>Subjek</th><th>Correlation ID</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a) => {
                  const k = WAKTU_KATEGORI[a.actionCode];
                  return (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap text-xs text-slate-600">{tanggalWaktu(a.occurredAt)}</td>
                      <td>
                        <p className="text-xs font-bold text-navy-950">{a.actorName}</p>
                        <p className="text-[10px] font-semibold uppercase text-slate-400">{a.actorRole}</p>
                      </td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k?.tone ?? "bg-slate-100 text-slate-600"}`}>
                          {k?.label ?? a.actionCode}
                        </span>
                      </td>
                      <td className="max-w-md text-xs text-slate-700">{a.summary}</td>
                      <td className="text-[11px] text-slate-500">{a.subjectType}{a.subjectId ? ` · ${a.subjectId}` : ""}</td>
                      <td className="font-mono text-[10px] text-slate-400">{a.correlationId.slice(0, 8)}…</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div id="outbox"></div>
      <Card className="mt-6">
        <CardHeader
          title={`Outbox events (${outbox.length} terakhir)`}
          desc="Event disimpan atomik bersama mutasi domain, lalu diproses dispatcher. Gagal berulang menuju dead-letter tanpa menggagalkan transaksi lokal."
        />
        {outbox.length === 0 ? (
          <EmptyState title="Belum ada event outbox" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Event</th><th>Aggregate</th><th>Payload</th><th>Status</th><th>Attempts</th><th>Waktu proses</th>
                </tr>
              </thead>
              <tbody>
                {outbox.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono text-xs font-bold text-navy-900">{o.eventType}</td>
                    <td className="text-xs text-slate-600">{o.aggregateType} · {o.aggregateId}</td>
                    <td className="max-w-xs truncate font-mono text-[10px] text-slate-500">{o.payload}</td>
                    <td><Badge s={o.status} /></td>
                    <td className="text-xs">{o.attempts}</td>
                    <td className="text-xs text-slate-500">{o.processedAt ? tanggalWaktu(o.processedAt) : "menunggu dispatcher"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Pada produksi (Fase 2+): dispatcher outbox berjalan lewat cron/worker shared hosting dengan retry terbatas,
        backoff eksponensial, dead-letter, dan konsumer idempoten — sesuai pola transactional outbox Developer Pack.
      </p>
    </>
  );
}
