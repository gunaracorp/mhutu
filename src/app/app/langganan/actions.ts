"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

// ===== Batch 10 (ADR-044) — Perubahan paket langganan =====
// Pola berversi: baris langganan lama ditutup (endedAt), baris baru lahir —
// riwayat tidak pernah diubah. Keputusan HANYA DIREKTUR (bukan FINANCE/ops) —
// kontrak SaaS adalah keputusan pemilik entitas.

export async function ubahPaket(formData: FormData) {
  const user = await requireUser("langganan");
  if (user.role !== "DIREKTUR") redirect("/app/langganan?err=peran");

  const planCode = String(formData.get("planCode") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 280) || null;

  const plan = await db.subscriptionPlan.findUnique({ where: { code: planCode } });
  if (!plan || !plan.isActive) redirect("/app/langganan?err=plan");
  const langgananAktif = await db.tenantSubscription.findFirst({
    where: { tenantId: user.tenantId, endedAt: null },
    orderBy: { startedAt: "desc" },
  });
  if (langgananAktif && langgananAktif.planCode === planCode) {
    redirect("/app/langganan?err=sama");
  }

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 12);

  await db.$transaction(async (tx) => {
    if (langgananAktif) {
      await tx.tenantSubscription.update({
        where: { id: langgananAktif.id },
        data: { endedAt: now, note: langgananAktif.note ?? null },
      });
    }
    const baru = await tx.tenantSubscription.create({
      data: {
        tenantId: user.tenantId,
        planCode: plan.code,
        status: "active",
        startedAt: now,
        periodEndAt: periodEnd,
        note: note ?? `Perubahan paket ke ${plan.name}`,
        changedByName: user.name,
        changedByRole: user.role,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "SUBSCRIPTION_CHANGED",
      subjectType: "TenantSubscription",
      subjectId: baru.publicId,
      summary: `Paket langganan diubah ke ${plan.name} (${plan.code}) — ${plan.maxUsers} pengguna, ${plan.maxBookingsPerMonth} booking/bulan, ${plan.maxStorageMb} MB`,
      meta: { dari: langgananAktif?.planCode ?? "-", ke: plan.code, hargaBulanan: plan.monthlyPriceAmount },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "TenantSubscription",
      aggregateId: baru.publicId,
      eventType: "SubscriptionChanged",
      payload: { dari: langgananAktif?.planCode ?? null, ke: plan.code, startedAt: now.toISOString() },
    });
  });

  revalidatePath("/app/langganan");
  redirect("/app/langganan?ok=ubah");
}

// Tandai pembayaran tertunda (past_due) — status dijaga pada baris aktif; riwayat tetap.
export async function tandaiPastDue(_formData: FormData) {
  const user = await requireUser("langganan");
  if (user.role !== "DIREKTUR") redirect("/app/langganan?err=peran");

  const langgananAktif = await db.tenantSubscription.findFirst({
    where: { tenantId: user.tenantId, endedAt: null, status: "active" },
    orderBy: { startedAt: "desc" },
  });
  if (!langgananAktif) redirect("/app/langganan?err=tidak_ada");

  await db.$transaction(async (tx) => {
    await tx.tenantSubscription.update({ where: { id: langgananAktif.id }, data: { status: "past_due" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "SUBSCRIPTION_PAST_DUE",
      subjectType: "TenantSubscription",
      subjectId: langgananAktif.publicId,
      summary: `Langganan paket ${langgananAktif.planCode} ditandai pembayaran tertunda (past_due) — pengingat invoice bulanan`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "TenantSubscription",
      aggregateId: langgananAktif.publicId,
      eventType: "SubscriptionPastDue",
      payload: { planCode: langgananAktif.planCode },
    });
  });

  revalidatePath("/app/langganan");
  redirect("/app/langganan?ok=past_due");
}

// Pulihkan dari past_due ke active (bukti pembayaran dicatat manual di demo).
export async function pulihkanLangganan(_formData: FormData) {
  const user = await requireUser("langganan");
  if (user.role !== "DIREKTUR") redirect("/app/langganan?err=peran");

  const langgananAktif = await db.tenantSubscription.findFirst({
    where: { tenantId: user.tenantId, endedAt: null, status: "past_due" },
    orderBy: { startedAt: "desc" },
  });
  if (!langgananAktif) redirect("/app/langganan?err=tidak_ada");

  await db.$transaction(async (tx) => {
    await tx.tenantSubscription.update({ where: { id: langgananAktif.id }, data: { status: "active" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "SUBSCRIPTION_REACTIVATED",
      subjectType: "TenantSubscription",
      subjectId: langgananAktif.publicId,
      summary: `Langganan paket ${langgananAktif.planCode} pulih dari past_due ke active`,
    });
  });

  revalidatePath("/app/langganan");
  redirect("/app/langganan?ok=pulih");
}
