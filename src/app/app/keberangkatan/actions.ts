"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { canTransition, DEPARTURE_TRANSITIONS, label } from "@/lib/state";

export async function ubahReadiness(formData: FormData) {
  const user = await requireUser("keberangkatan");
  if (!["DIREKTUR", "OPERASIONAL", "KEPATUHAN"].includes(user.role)) {
    redirect("/app/keberangkatan?err=izin");
  }
  const checkId = Number(formData.get("checkId"));
  const next = String(formData.get("next"));
  const departId = Number(formData.get("departId"));

  const check = await db.readinessCheck.findUnique({ where: { id: checkId }, include: { departure: true } });
  if (!check || check.departure.tenantId !== user.tenantId) redirect("/app/keberangkatan?err=tidak_ditemukan");
  if (!["unknown", "ready", "at_risk", "blocked"].includes(next)) redirect("/app/keberangkatan?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.readinessCheck.update({ where: { id: checkId }, data: { status: next } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "READINESS_UPDATED",
      subjectType: "ReadinessCheck",
      subjectId: checkId,
      summary: `Readiness ${check.departure.code} — ${check.label}: ${label(check.status)} → ${label(next)}`,
      meta: { from: check.status, to: next },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Departure",
      aggregateId: check.departure.code,
      eventType: "DepartureReadinessChanged",
      payload: { departure: check.departure.code, checkCode: check.checkCode, to: next },
    });
  });

  revalidatePath(`/app/keberangkatan/${departId}`);
  revalidatePath("/app/keberangkatan");
  revalidatePath("/app");
}

export async function ubahStatusKeberangkatan(formData: FormData) {
  const user = await requireUser("keberangkatan");
  const departId = Number(formData.get("departId"));
  const next = String(formData.get("next"));

  const d = await db.departure.findUnique({ where: { id: departId }, include: { readiness: true } });
  if (!d || d.tenantId !== user.tenantId) redirect("/app/keberangkatan?err=tidak_ditemukan");
  if (!canTransition(DEPARTURE_TRANSITIONS, d.status, next)) redirect("/app/keberangkatan?err=transisi");

  // Gate release: tidak boleh "departed" jika readiness belum siap (hard blocker mengalahkan)
  if (next === "departed") {
    const hard = d.readiness.filter((c) => c.isHardBlocker);
    if (hard.some((c) => c.status !== "ready")) {
      redirect(`/app/keberangkatan/${departId}?err=gate`);
    }
    const belum = d.readiness.filter((c) => c.status === "blocked");
    if (belum.length > 0) {
      redirect(`/app/keberangkatan/${departId}?err=gate`);
    }
  }

  await db.$transaction(async (tx) => {
    await tx.departure.update({ where: { id: departId }, data: { status: next } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "DEPARTURE_STATUS_CHANGED",
      subjectType: "Departure",
      subjectId: d.code,
      summary: `Status keberangkatan ${d.code}: ${label(d.status)} → ${label(next)}`,
      meta: { from: d.status, to: next },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Departure",
      aggregateId: d.code,
      eventType: next === "departed" ? "DepartureReleased" : "DepartureStatusChanged",
      payload: { from: d.status, to: next },
    });
  });

  revalidatePath(`/app/keberangkatan/${departId}`);
  revalidatePath("/app/keberangkatan");
  revalidatePath("/app");
}
