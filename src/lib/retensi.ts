// ===== Batch 10 (ADR-045) — Retensi data siklus-hidup & purge teraudit =====
// Prinsip: HANYA data siklus pendek yang dibersihkan (outbox selesai, OTP kedaluwarsa,
// notifikasi terbaca). Data buku besar & audit TIDAK PERNAH disentuh (immutable):
// AuditEvent, JournalEntry/Lines, Invoice, Receipt, Booking, dll. tetap utuh.
// Jejak purge sendiri append-only (RetentionRun + AuditEvent PURGE_*).

import { type PrismaClient, type Prisma } from "@prisma/client";

export const RETENSI_KUNCI = {
  outbox: "retensi_outbox_hari",
  otp: "retensi_otp_hari",
  notif: "retensi_notifikasi_hari",
} as const;

export const RETENSI_DEFAULT_HARI: Record<keyof typeof RETENSI_KUNCI, number> = {
  outbox: 180,
  otp: 90,
  notif: 365,
};

// Cutoff deterministik: now - hari*24 jam. Bagian kedua kunci uji mirror.
export function cutoffDariHari(now: Date, hari: number): Date {
  if (!Number.isFinite(hari) || hari <= 0) return new Date(now.getTime());
  return new Date(now.getTime() - Math.floor(hari) * 86_400_000);
}

// Urutan purge deterministik per kategori — FIFO berdasarkan kolom waktu.
export type KandidatPurge = {
  outbox: number;
  otp: number;
  notif: number;
};

// Hitung kandidat dari baris nyata (dipakai halaman & uji mirror dengan data sama).
export function hitungKandidat(
  outboxRows: Array<{ status: string; processedAt: Date | null; id: number }>,
  otpRows: Array<{ expiresAt: Date; id: number }>,
  notifRows: Array<{ readAt: Date | null; id: number }>,
  cutoffs: { outboxAt: Date; otpAt: Date; notifAt: Date },
  limitPerKategori = 200
): KandidatPurge {
  const outbox = outboxRows
    .filter((r) => (r.status === "delivered" || r.status === "dead_letter") && r.processedAt != null && r.processedAt.getTime() < cutoffs.outboxAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, limitPerKategori);
  const otp = otpRows
    .filter((r) => r.expiresAt.getTime() < cutoffs.otpAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, limitPerKategori);
  const notif = notifRows
    .filter((r) => r.readAt != null && r.readAt.getTime() < cutoffs.notifAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, limitPerKategori);
  return { outbox: outbox.length, otp: otp.length, notif: notif.length };
}

// Tabel yang TIDAK BOLEH disentuh purge — dokumentasi mesin, diuji di verify.
export const TABEL_IMMUTABLE = [
  "AuditEvent",
  "JournalEntry",
  "JournalLine",
  "Invoice",
  "Receipt",
  "Booking",
  "Commission",
  "RetentionRun",
] as const;

export function catatanRetensi(jendela: { outbox: number; otp: number; notif: number }): string {
  return `outbox ${jendela.outbox}d, otp ${jendela.otp}d, notif ${jendela.notif}d`;
}

// ===== Eksekutor purge (server-only) =====
// Dipanggil cron endpoint /api/cron/purge dan aksi manual DIREKTUR.
// dryRun = true → hitung saja (tanpa hapus). Selalu mencatat RetentionRun +
// AuditEvent (jejak purge append-only). Tabel immutable tidak disentuh.
export type HasilPurge = {
  dryRun: boolean;
  outboxDeleted: number;
  otpDeleted: number;
  notificationDeleted: number;
  retentionNote: string;
};

type DbPurge = PrismaClient | Prisma.TransactionClient;

export async function jalankanPurge(
  db: DbPurge,
  auditFn: (data: { tenantId: number; actorName: string; actorRole: string; actionCode: string; subjectType: string; subjectId?: string | number | null; summary: string; meta?: Record<string, unknown> }) => Promise<unknown>,
  opts: { tenantId: number; jendela: { outbox: number; otp: number; notif: number }; now: Date; dryRun: boolean; mode: "cron" | "manual"; actorName: string }
): Promise<HasilPurge> {
  const cutoffs = {
    outboxAt: cutoffDariHari(opts.now, opts.jendela.outbox),
    otpAt: cutoffDariHari(opts.now, opts.jendela.otp),
    notifAt: cutoffDariHari(opts.now, opts.jendela.notif),
  };

  const outboxRows = await db.outboxEvent.findMany({
    where: { tenantId: opts.tenantId, status: { in: ["delivered", "dead_letter"] } },
    select: { id: true, status: true, processedAt: true },
  });
  const otpRows = await db.portalOtp.findMany({
    where: { tenantId: opts.tenantId },
    select: { id: true, expiresAt: true },
  });
  const notifRows = await db.notification.findMany({
    where: { tenantId: opts.tenantId, readAt: { not: null } },
    select: { id: true, readAt: true },
  });

  const kandidat = hitungKandidat(outboxRows, otpRows, notifRows, cutoffs, 200);
  const hasil: HasilPurge = {
    dryRun: opts.dryRun,
    outboxDeleted: 0,
    otpDeleted: 0,
    notificationDeleted: 0,
    retentionNote: catatanRetensi(opts.jendela),
  };
  if (opts.dryRun) {
    hasil.outboxDeleted = kandidat.outbox;
    hasil.otpDeleted = kandidat.otp;
    hasil.notificationDeleted = kandidat.notif;
    return hasil;
  }

  // Hapus dengan ID eksplisit (FIFO, batas per kategori) — bukan deleteMany buta.
  const idOutbox = outboxRows
    .filter((r) => (r.status === "delivered" || r.status === "dead_letter") && r.processedAt != null && r.processedAt.getTime() < cutoffs.outboxAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, 200);
  const idOtp = otpRows
    .filter((r) => r.expiresAt.getTime() < cutoffs.otpAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, 200);
  const idNotif = notifRows
    .filter((r) => r.readAt != null && r.readAt.getTime() < cutoffs.notifAt.getTime())
    .map((r) => r.id)
    .sort((a, b) => a - b)
    .slice(0, 200);

  if (idOutbox.length > 0) hasil.outboxDeleted = (await db.outboxEvent.deleteMany({ where: { id: { in: idOutbox } } })).count;
  if (idOtp.length > 0) hasil.otpDeleted = (await db.portalOtp.deleteMany({ where: { id: { in: idOtp } } })).count;
  if (idNotif.length > 0) hasil.notificationDeleted = (await db.notification.deleteMany({ where: { id: { in: idNotif } } })).count;

  await db.retentionRun.create({
    data: {
      tenantId: opts.tenantId,
      mode: opts.mode,
      dryRun: false,
      outboxDeleted: hasil.outboxDeleted,
      otpDeleted: hasil.otpDeleted,
      notificationDeleted: hasil.notificationDeleted,
      retentionNote: hasil.retentionNote,
      actorName: opts.actorName,
    },
  });
  await auditFn({
    tenantId: opts.tenantId,
    actorName: opts.actorName,
    actorRole: opts.mode === "cron" ? "SISTEM" : "DIREKTUR",
    actionCode: "RETENTION_PURGE",
    subjectType: "RetentionRun",
    subjectId: opts.tenantId,
    summary: `Purge retensi (${opts.mode}${opts.dryRun ? " dry-run" : ""}): outbox ${hasil.outboxDeleted}, otp ${hasil.otpDeleted}, notif ${hasil.notificationDeleted} — jendela ${hasil.retentionNote}. Audit & jurnal tidak disentuh.`,
    meta: { ...hasil },
  });
  return hasil;
}
