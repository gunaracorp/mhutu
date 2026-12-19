"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jalankanPurge, RETENSI_DEFAULT_HARI } from "@/lib/retensi";
import { logAudit } from "@/lib/audit";

// ===== Batch 10 (ADR-045) — Purge retensi manual (DIREKTUR) =====
// Manual purge dari halaman audit: kandidat dihitung dari jendela retensi efektif
// per tenant (config berversi), hapus terbatas 200/kategori, jejak RetentionRun +
// AuditEvent PURGE. Audit & jurnal TIDAK disentuh.

function ambilIntEfektif(rows: Array<{ key: string; value: string; effectiveFrom: Date }>, key: string, now: Date, fallback: number): number {
  const kandidat = rows
    .filter((r) => r.key === key && r.effectiveFrom.getTime() <= now.getTime())
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  const n = Number(kandidat[0]?.value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export async function jalankanPurgeManual(_formData: FormData) {
  const user = await requireUser("audit");
  if (user.role !== "DIREKTUR") redirect("/app/audit?err=peran");

  const now = new Date();
  const cfg = await db.configItem.findMany({ where: { tenantId: user.tenantId }, select: { key: true, value: true, effectiveFrom: true } });
  const jendela = {
    outbox: ambilIntEfektif(cfg, "retensi_outbox_hari", now, RETENSI_DEFAULT_HARI.outbox),
    otp: ambilIntEfektif(cfg, "retensi_otp_hari", now, RETENSI_DEFAULT_HARI.otp),
    notif: ambilIntEfektif(cfg, "retensi_notifikasi_hari", now, RETENSI_DEFAULT_HARI.notif),
  };

  const hasil = await jalankanPurge(db, (data) => logAudit(db, data), {
    tenantId: user.tenantId,
    jendela,
    now,
    dryRun: false,
    mode: "manual",
    actorName: user.name,
  });

  revalidatePath("/app/audit");
  redirect(`/app/audit?ok=purge&outbox=${hasil.outboxDeleted}&otp=${hasil.otpDeleted}&notif=${hasil.notificationDeleted}`);
}
