"use server";

// Batch 9 (ADR-042) — CRM aktivitas terpadu + rujukan (referral).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

const KINDS = ["telepon", "wa", "kunjungan", "email", "penagihan", "lainnya"];

export async function buatAktivitas(formData: FormData) {
  const user = await requireUser("crm");
  const kind = String(formData.get("kind") ?? "telepon");
  const subject = String(formData.get("subject") ?? "").trim();
  const detail = String(formData.get("detail") ?? "").trim() || null;
  const leadId = Number(formData.get("leadId") ?? 0);
  const dueAt = String(formData.get("dueAt") ?? "").trim();
  if (!subject || !KINDS.includes(kind)) redirect("/app/crm?err=isi");
  if (!Number.isInteger(leadId) || leadId <= 0) redirect("/app/crm?err=isi");

  const lead = await db.lead.findFirst({ where: { id: leadId, tenantId: user.tenantId } });
  if (!lead) redirect("/app/crm?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.crmActivity.create({
      data: {
        tenantId: user.tenantId, kind, subject, detail,
        refType: "Lead", refPublicId: lead.publicId, leadId,
        dueAt: dueAt ? new Date(dueAt) : null,
        ownerName: user.name, ownerRole: user.role,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "CRM_ACTIVITY_CREATED", subjectType: "Lead", subjectId: lead.publicId,
      summary: `Aktivitas ${kind}: ${subject} — lead ${lead.name}`,
      meta: { kind, leadId, dueAt: dueAt || null },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "CrmActivity", aggregateId: lead.publicId,
      eventType: "CRM_ACTIVITY_CREATED", payload: { kind, subject, leadId },
    });
  });
  revalidatePath("/app/crm");
  redirect("/app/crm");
}

// Selesaikan aktivitas — outcome WAJIB (tidak ada "selesai" tanpa hasil terdokumentasi).
export async function selesaikanAktivitas(formData: FormData) {
  const user = await requireUser("crm");
  const id = Number(formData.get("id"));
  const outcome = String(formData.get("outcome") ?? "").trim();
  if (!Number.isInteger(id) || !outcome) redirect("/app/crm?err=isi");

  const act = await db.crmActivity.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!act) redirect("/app/crm?err=tidak_ditemukan");
  if (act.done) redirect("/app/crm?err=status_final");

  await db.$transaction(async (tx) => {
    await tx.crmActivity.update({ where: { id: act.id }, data: { done: true, doneAt: new Date(), outcome } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "CRM_ACTIVITY_DONE", subjectType: "CrmActivity", subjectId: act.publicId,
      summary: `Aktivitas "${act.subject}" selesai — hasil: ${outcome}`,
      meta: { outcome },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "CrmActivity", aggregateId: act.publicId,
      eventType: "CRM_ACTIVITY_DONE", payload: { subject: act.subject, outcome },
    });
  });
  revalidatePath("/app/crm");
  redirect("/app/crm");
}

// Tandai sumber rujukan lead (agen atau nama kontak).
export async function tandaiRujukan(formData: FormData) {
  const user = await requireUser("crm");
  const leadId = Number(formData.get("leadId"));
  const agentIdRaw = Number(formData.get("agentId") ?? 0);
  const referredByName = String(formData.get("referredByName") ?? "").trim() || null;
  if (!Number.isInteger(leadId)) redirect("/app/crm?err=isi");
  const lead = await db.lead.findFirst({ where: { id: leadId, tenantId: user.tenantId } });
  if (!lead) redirect("/app/crm?err=tidak_ditemukan");

  let agentId: number | null = null;
  if (agentIdRaw > 0) {
    const agent = await db.agent.findFirst({ where: { id: agentIdRaw, tenantId: user.tenantId } });
    if (!agent) redirect("/app/crm?err=tidak_ditemukan");
    agentId = agent.id;
  }
  if (!agentId && !referredByName) redirect("/app/crm?err=isi");

  await db.$transaction(async (tx) => {
    await tx.lead.update({
      where: { id: lead.id },
      data: { referredByAgentId: agentId, referredByName: agentId ? null : referredByName },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "LEAD_REFERRAL_SET", subjectType: "Lead", subjectId: lead.publicId,
      summary: `Rujukan lead ${lead.name}: ${agentId ? `agen #${agentId}` : referredByName}`,
    });
  });
  revalidatePath("/app/crm");
  redirect("/app/crm");
}
