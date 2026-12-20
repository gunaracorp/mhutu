"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { jalankanPurge, RETENSI_DEFAULT_HARI } from "@/lib/retensi";
import { logAudit } from "@/lib/audit";
import { ikhtisarArsip, labelArsipValid, type BarisArsip } from "@/lib/arsip-audit";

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

// ===== Batch 11 (ADR-048) — Arsip audit bundel terpisah =====
// SNAPSHOT rentang rantai audit ke tabel AuditArchive (+ tercantum di bundel
// mhutu-export-v1): payload JSON kanonik + sha256 + jangkar rantai. AuditEvent
// TIDAK disentuh (immutable per ADR-045). Keutuhan rentang dapat diverifikasi
// mandiri di luar DB hidup — portabilitas ke auditor/regulator.
// Kewenangan: DIREKTUR & KEPATUHAN (pemilik tata kelola jejak audit);
// FINANCE hanya membaca. Label unik per tenant (mis. "Q4-2026", "pralunas-2026-12").
export async function buatArsipAudit(formData: FormData) {
  const user = await requireUser("audit");
  if (user.role !== "DIREKTUR" && user.role !== "KEPATUHAN") redirect("/app/audit?err=peran_arsip");

  const label = String(formData.get("label") ?? "").trim();
  if (!labelArsipValid(label)) redirect("/app/audit?err=label_arsip");

  const sudah = await db.auditArchive.findUnique({ where: { tenantId_label: { tenantId: user.tenantId, label } } });
  if (sudah) redirect("/app/audit?err=label_arsip_ada");

  const events = await db.auditEvent.findMany({
    where: { tenantId: user.tenantId, hash: { not: null } },
    orderBy: { entryNo: "asc" },
  });
  if (events.length === 0) redirect("/app/audit?err=arsip_kosong");

  const baris: BarisArsip[] = events.map((e) => ({
    entryNo: e.entryNo ?? 0,
    occurredAt: e.occurredAt.toISOString(),
    actorName: e.actorName,
    actorRole: e.actorRole,
    actionCode: e.actionCode,
    subjectType: e.subjectType,
    subjectId: e.subjectId,
    summary: e.summary,
    prevHash: e.prevHash,
    hash: e.hash,
  }));
  const ikhtisar = ikhtisarArsip(baris);

  const arsip = await db.auditArchive.create({
    data: {
      tenantId: user.tenantId,
      label,
      firstEntryNo: ikhtisar.firstEntryNo,
      lastEntryNo: ikhtisar.lastEntryNo,
      eventCount: ikhtisar.eventCount,
      lastHash: ikhtisar.lastHash,
      payloadSha256: ikhtisar.payloadSha256,
      createdBy: user.name,
    },
  });

  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "AUDIT_ARCHIVED",
    subjectType: "AuditArchive",
    subjectId: arsip.id,
    summary: `Arsip audit "${label}" dibuat: rentang entryNo ${ikhtisar.firstEntryNo}–${ikhtisar.lastEntryNo} (${ikhtisar.eventCount} event), sha256 ${ikhtisar.payloadSha256.slice(0, 12)}…`,
  });

  revalidatePath("/app/audit");
  redirect("/app/audit?ok=arsip");
}
