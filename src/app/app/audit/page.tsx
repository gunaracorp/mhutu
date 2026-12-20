import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, EmptyState, Alert } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { verifyAuditChain } from "@/lib/audit";
import { cutoffDariHari, RETENSI_DEFAULT_HARI, TABEL_IMMUTABLE, hitungKandidat } from "@/lib/retensi";
import { verifikasiArsip, type BarisArsip } from "@/lib/arsip-audit";
import { jalankanPurgeManual, buatArsipAudit } from "./actions";

export const metadata = { title: "Audit & Outbox" };

const WAKTU_KATEGORI: Record<string, { label: string; tone: string }> = {
  BOOKING_CREATED: { label: "Booking dibuat", tone: "bg-pine-100 text-pine-800" },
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
  LEAD_CREATED: { label: "Lead dibuat", tone: "bg-pine-100 text-pine-800" },
  LEAD_STATUS_CHANGED: { label: "Status lead", tone: "bg-sky-100 text-sky-800" },
  LEAD_CONVERTED: { label: "Lead dikonversi", tone: "bg-emerald-100 text-emerald-800" },
  LICENSE_REVIEWED: { label: "Izin ditinjau", tone: "bg-zamrud-100 text-zamrud-700" },
  COMPLIANCE_TASK_DONE: { label: "Tugas kepatuhan selesai", tone: "bg-emerald-100 text-emerald-800" },
  DEMO_LOGIN: { label: "Login demo", tone: "bg-slate-200 text-slate-700" },
  // Batch 11 — keamanan & arsip (ADR-047/048)
  LOGIN_PASSWORD: { label: "Masuk (kata sandi)", tone: "bg-emerald-100 text-emerald-800" },
  LOGIN_MFA_TOTP: { label: "Masuk (MFA TOTP)", tone: "bg-emerald-100 text-emerald-800" },
  LOGIN_MFA_BACKUP: { label: "Masuk (kode cadangan)", tone: "bg-amber-100 text-amber-800" },
  LOGIN_GAGAL: { label: "Masuk gagal", tone: "bg-rose-100 text-rose-700" },
  MFA_SETUP_STARTED: { label: "MFA mulai provisioning", tone: "bg-sky-100 text-sky-800" },
  MFA_ENABLED: { label: "MFA diaktifkan", tone: "bg-emerald-100 text-emerald-800" },
  MFA_DISABLED: { label: "MFA dimatikan", tone: "bg-amber-100 text-amber-900" },
  MFA_BACKUP_REGENERATED: { label: "Kode cadangan dibuat ulang", tone: "bg-sky-100 text-sky-800" },
  MFA_LOGIN_GAGAL: { label: "Verifikasi MFA gagal", tone: "bg-rose-100 text-rose-700" },
  MFA_STATE_RUSAK: { label: "Secret MFA rusak (fail-closed)", tone: "bg-rose-100 text-rose-700" },
  PASSWORD_CHANGED: { label: "Kata sandi diganti", tone: "bg-violet-100 text-violet-800" },
  AUDIT_ARCHIVED: { label: "Arsip audit dibuat", tone: "bg-zamrud-100 text-zamrud-700" },
  // Batch 4.5
  POLICY_CREATED: { label: "Kebijakan didaftarkan", tone: "bg-violet-100 text-violet-800" },
  POLICY_REVIEWED: { label: "Kebijakan ditinjau", tone: "bg-zamrud-100 text-zamrud-700" },
  SUPPLIER_CREATED: { label: "Pemasok didaftarkan", tone: "bg-sky-100 text-sky-800" },
  SUPPLIER_ORDER_CREATED: { label: "PO pemasok dibuat", tone: "bg-pine-100 text-pine-800" },
  SUPPLIER_ORDER_STATUS: { label: "Status PO pemasok", tone: "bg-indigo-100 text-indigo-800" },
  CASE_OPENED: { label: "Kasus dibuka", tone: "bg-rose-100 text-rose-700" },
  CASE_UPDATED: { label: "Kasus diperbarui", tone: "bg-amber-100 text-amber-800" },
  CASE_STATUS_CHANGED: { label: "Status kasus", tone: "bg-violet-100 text-violet-800" },
  ASK_DATA_REFUSED: { label: "Tanya data ditolak/abstain", tone: "bg-slate-200 text-slate-700" },
  EXPORT_EXECUTED: { label: "Ekspor data dijalankan", tone: "bg-sky-100 text-sky-800" },
  RETENTION_PURGE: { label: "Purge retensi dijalankan", tone: "bg-amber-100 text-amber-900" },
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; outbox?: string; otp?: string; notif?: string }>;
}) {
  const user = await requireUser("audit");
  const { ok, err, outbox: okOutbox, otp: okOtp, notif: okNotif } = await searchParams;

  const now = new Date();
  const [audits, outbox, chain, cfg, retentionRuns, outboxSemua, otpSemua, notifTerbaca, arsipRows] = await Promise.all([
    db.auditEvent.findMany({ where: { tenantId: user.tenantId }, orderBy: { occurredAt: "desc" }, take: 60 }),
    db.outboxEvent.findMany({ where: { tenantId: user.tenantId }, orderBy: { id: "desc" }, take: 30 }),
    verifyAuditChain(db, user.tenantId),
    db.configItem.findMany({ where: { tenantId: user.tenantId }, select: { key: true, value: true, effectiveFrom: true } }),
    db.retentionRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { ranAt: "desc" }, take: 10 }),
    db.outboxEvent.findMany({ where: { tenantId: user.tenantId, status: { in: ["delivered", "dead_letter"] } }, select: { id: true, status: true, processedAt: true } }),
    db.portalOtp.findMany({ where: { tenantId: user.tenantId }, select: { id: true, expiresAt: true } }),
    db.notification.findMany({ where: { tenantId: user.tenantId, readAt: { not: null } }, select: { id: true, readAt: true } }),
    db.auditArchive.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" }, take: 12 }),
  ]);

  // Batch 11 — verifikasi mandiri setiap arsip terhadap rentang event saat ini
  const verifikasiArsipRows = await Promise.all(
    arsipRows.map(async (a) => {
      const events = await db.auditEvent.findMany({
        where: { tenantId: user.tenantId, hash: { not: null }, entryNo: { gte: a.firstEntryNo, lte: a.lastEntryNo } },
        orderBy: { entryNo: "asc" },
      });
      const baris: BarisArsip[] = events.map((e) => ({
        entryNo: e.entryNo ?? 0, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName,
        actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType,
        subjectId: e.subjectId, summary: e.summary, prevHash: e.prevHash, hash: e.hash,
      }));
      return { arsip: a, hasil: verifikasiArsip({ firstEntryNo: a.firstEntryNo, lastEntryNo: a.lastEntryNo, eventCount: a.eventCount, lastHash: a.lastHash, payloadSha256: a.payloadSha256 }, baris) };
    })
  );

  // Jendela retensi efektif (config berversi → fallback default ADR-045)
  const ambilInt = (key: string, fallback: number) => {
    const k = cfg
      .filter((r) => r.key === key && r.effectiveFrom.getTime() <= now.getTime())
      .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
    const n = Number(k[0]?.value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
  };
  const jendela = {
    outbox: ambilInt("retensi_outbox_hari", RETENSI_DEFAULT_HARI.outbox),
    otp: ambilInt("retensi_otp_hari", RETENSI_DEFAULT_HARI.otp),
    notif: ambilInt("retensi_notifikasi_hari", RETENSI_DEFAULT_HARI.notif),
  };
  const kandidat = hitungKandidat(outboxSemua, otpSemua, notifTerbaca, {
    outboxAt: cutoffDariHari(now, jendela.outbox),
    otpAt: cutoffDariHari(now, jendela.otp),
    notifAt: cutoffDariHari(now, jendela.notif),
  });

  return (
    <>
      <PageHeader
        title="Audit Trail & Outbox"
        desc="Append-only: catatan audit tidak dapat diubah atau dihapus dari aplikasi. Sejak Batch 4.5 setiap event dirantai hash (tamper-evident)."
      />

      {err === "peran" ? <Alert kind="error">Purge manual hanya oleh DIREKTUR.</Alert> : null}
      {err === "peran_arsip" ? <Alert kind="error">Membuat arsip audit hanya oleh DIREKTUR / KEPATUHAN.</Alert> : null}
      {err === "label_arsip" ? <Alert kind="error">Label arsip tidak valid (3–40 karakter; huruf, angka, titik, tanda hubung, garis bawah).</Alert> : null}
      {err === "label_arsip_ada" ? <Alert kind="error">Label arsip sudah dipakai di tenant ini — pilih label lain.</Alert> : null}
      {err === "arsip_kosong" ? <Alert kind="error">Belum ada event audit berantai untuk diarsipkan.</Alert> : null}
      {ok === "purge" ? (
        <Alert kind="success">
          Purge retensi selesai — outbox {okOutbox ?? "0"}, OTP {okOtp ?? "0"}, notifikasi terbaca {okNotif ?? "0"} baris dibersihkan. Jejak eksekusi masuk tabel RetentionRun + rantai audit.
        </Alert>
      ) : null}
      {ok === "arsip" ? (
        <Alert kind="success">
          Arsip audit berhasil dibuat — snapshot rentang rantai + sha256 terkunci. Data audit asli tetap utuh (append-only); arsip ikut tercantum di bundel ekspor.
        </Alert>
      ) : null}

      {/* Rantai hash — bukti integritas */}
      <Card className={chain.ok ? "ring-2 ring-emerald-300" : "ring-2 ring-rose-300"}>
        <CardHeader
          title="Integritas rantai audit (tamper-evident)"
          desc="hash = sha256(prevHash | entryNo | konten). Jika ada baris yang dimodifikasi setelah posting, verifikasi gagal pada entryNo yang bersangkutan."
          action={
            <span className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${chain.ok ? "bg-emerald-100 text-emerald-800 ring-emerald-300" : "bg-rose-100 text-rose-800 ring-rose-300"}`}>
              {chain.ok ? "RANTAI UTUH" : "RANTAI PUTUS"}
            </span>
          }
        />
        <dl className="grid gap-3 px-5 py-4 sm:grid-cols-3">
          <div><dt className="text-[11px] font-bold uppercase text-slate-400">Event berantai</dt><dd className="mt-0.5 text-sm font-extrabold text-pine-950">{chain.checked}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase text-slate-400">Legacy (pra-rantai)</dt><dd className="mt-0.5 text-sm font-extrabold text-slate-500">{chain.legacy}</dd></div>
          <div><dt className="text-[11px] font-bold uppercase text-slate-400">Status</dt><dd className="mt-0.5 text-sm font-extrabold text-pine-950">{chain.reason}</dd></div>
        </dl>
        <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
          Produksi: tabel audit hanya diberi hak INSERT/SELECT (tanpa UPDATE/DELETE) dan verifikasi rantai dijadwalkan berkala — hasil diverifikasi juga masuk rantai.
        </p>
      </Card>

      <Card className="mt-6">
        <CardHeader title={`Event audit (${audits.length} terakhir)`} desc="Siapa, kapan, apa, dan konteks — dengan correlation id per aksi dan nomor rantai." />
        {audits.length === 0 ? (
          <EmptyState title="Belum ada event audit" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>#</th><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Ringkasan</th><th>Subjek</th><th>Hash</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a) => {
                  const k = WAKTU_KATEGORI[a.actionCode];
                  return (
                    <tr key={a.id}>
                      <td className="text-[11px] font-bold text-slate-400">{a.entryNo ?? "—"}</td>
                      <td className="whitespace-nowrap text-xs text-slate-600">{tanggalWaktu(a.occurredAt)}</td>
                      <td>
                        <p className="text-xs font-bold text-pine-950">{a.actorName}</p>
                        <p className="text-[10px] font-semibold uppercase text-slate-400">{a.actorRole}</p>
                      </td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${k?.tone ?? "bg-slate-100 text-slate-600"}`}>
                          {k?.label ?? a.actionCode}
                        </span>
                      </td>
                      <td className="max-w-md text-xs text-slate-700">{a.summary}</td>
                      <td className="text-[11px] text-slate-500">{a.subjectType}{a.subjectId ? ` · ${a.subjectId}` : ""}</td>
                      <td className="font-mono text-[10px] text-slate-400">{a.hash ? a.hash.slice(0, 10) + "…" : "legacy"}</td>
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
                    <td className="font-mono text-xs font-bold text-pine-900">{o.eventType}</td>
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

      {/* Batch 10 (ADR-045) — Retensi data siklus-hidup */}
      <div id="retensi"></div>
      <Card className="mt-6">
        <CardHeader
          title="Retensi data siklus-hidup (ADR-045)"
          desc="Purge hanya menyentuh data siklus pendek: outbox selesai/dead-letter, OTP kedaluwarsa, notifikasi terbaca. Buku besar & audit TIDAK PERNAH disentuh."
          action={
            user.role === "DIREKTUR" ? (
              <form action={jalankanPurgeManual}>
                <button type="submit" className="btn-primary btn-sm">Jalankan purge sekarang</button>
              </form>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase text-slate-500">Purge manual: hanya DIREKTUR</span>
            )
          }
        />
        <dl className="grid gap-3 px-5 py-4 sm:grid-cols-3">
          <div>
            <dt className="text-[11px] font-bold uppercase text-slate-400">Outbox selesai (≤ {jendela.outbox} hari)</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-pine-950">{kandidat.outbox} kandidat</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase text-slate-400">OTP kedaluwarsa (≤ {jendela.otp} hari)</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-pine-950">{kandidat.otp} kandidat</dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase text-slate-400">Notifikasi terbaca (≤ {jendela.notif} hari)</dt>
            <dd className="mt-0.5 text-sm font-extrabold text-pine-950">{kandidat.notif} kandidat</dd>
          </div>
        </dl>
        <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
          Tabel immutable (tidak disentuh purge): {TABEL_IMMUTABLE.join(", ")}. Cron endpoint: <code className="font-mono">POST /api/cron/purge</code> dengan header x-cron-secret — pola sama dengan outbox (503 tanpa env, 401 salah, 405 GET, idempoten).
        </p>
        {retentionRuns.length > 0 ? (
          <div className="overflow-x-auto border-t border-slate-100 scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Waktu</th><th>Mode</th><th>Outbox</th><th>OTP</th><th>Notifikasi</th><th>Jendela efektif</th><th>Aktor</th></tr>
              </thead>
              <tbody>
                {retentionRuns.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-xs text-slate-600">{tanggalWaktu(r.ranAt)}</td>
                    <td><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.mode === "cron" ? "bg-pine-100 text-pine-800" : "bg-zamrud-100 text-zamrud-700"}`}>{r.mode}</span></td>
                    <td className="text-xs">{r.outboxDeleted}</td>
                    <td className="text-xs">{r.otpDeleted}</td>
                    <td className="text-xs">{r.notificationDeleted}</td>
                    <td className="text-xs text-slate-500">{r.retentionNote}</td>
                    <td className="text-xs text-slate-600">{r.actorName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Belum ada eksekusi purge tercatat.</p>
        )}
      </Card>

      {/* Batch 11 (ADR-048) — Arsip audit bundel terpisah */}
      <Card className="mt-6">
        <CardHeader
          title="Arsip audit bundel terpisah (ADR-048)"
          desc="Snapshot berversi rentang rantai + sha256 payload + jangkar hash. AuditEvent TIDAK disentuh — arsip adalah salinan terverifikasi-mandiri untuk auditor/regulator, ikut bundel mhutu-export-v1."
          action={
            user.role === "DIREKTUR" || user.role === "KEPATUHAN" ? (
              <form action={buatArsipAudit} className="flex items-center gap-2">
                <input
                  name="label"
                  placeholder="mis. Q4-2026"
                  pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}"
                  required
                  className="w-36 rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-zamrud-500/60"
                />
                <button type="submit" className="btn-primary btn-sm">Buat arsip</button>
              </form>
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold uppercase text-slate-500">Buat arsip: DIREKTUR / KEPATUHAN</span>
            )
          }
        />
        {verifikasiArsipRows.length > 0 ? (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Label</th><th>Rentang entryNo</th><th>Event</th><th>sha256 payload</th><th>Jangkar utuh</th><th>Dibuat</th><th>Oleh</th></tr>
              </thead>
              <tbody>
                {verifikasiArsipRows.map(({ arsip, hasil }) => (
                  <tr key={arsip.id}>
                    <td className="font-mono text-xs font-bold text-pine-900">{arsip.label}</td>
                    <td className="whitespace-nowrap text-xs text-slate-600">{arsip.firstEntryNo} – {arsip.lastEntryNo}</td>
                    <td className="text-xs">{arsip.eventCount}</td>
                    <td className="font-mono text-[10px] text-slate-500">{arsip.payloadSha256.slice(0, 16)}…</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${hasil.ok ? "bg-emerald-100 text-emerald-800 ring-emerald-300" : "bg-rose-100 text-rose-800 ring-rose-300"}`}>
                        {hasil.ok ? "UTUH" : "PUTUS"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-600">{tanggalWaktu(arsip.createdAt)}</td>
                    <td className="text-xs text-slate-600">{arsip.createdBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-4 text-xs text-slate-500">Belum ada arsip. Buat arsip untuk mengunci snapshot rantai audit pada satu titik waktu (bukti integritas di luar database hidup).</p>
        )}
        <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">
          Uji skala Batch 11: rantai 5.200+ event terverifikasi penuh &lt; 1 detik; arsip terverifikasi ulang tanpa DB (payload + sha256 + jangkar). Ekspor CSV: <code className="font-mono">/api/export?jenis=arsip_audit</code>.
        </p>
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Pada produksi (Fase 2+): dispatcher outbox berjalan lewat cron/worker shared hosting dengan retry terbatas,
        backoff eksponensial, dead-letter, dan konsumer idempoten — sesuai pola transactional outbox Developer Pack.
      </p>
    </>
  );
}
