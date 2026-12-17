"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { LEAD_TRANSITIONS, canTransition } from "@/lib/state";

export async function buatLead(formData: FormData) {
  const user = await requireUser("leads");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/app/leads?err=nama");
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const email = String(formData.get("email") ?? "").trim() || null;
  const source = String(formData.get("source") ?? "WhatsApp");
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const nextFollowUp = String(formData.get("nextFollowUp") ?? "") || null;

  const lead = await db.lead.create({
    data: {
      tenantId: user.tenantId,
      name,
      phone,
      email,
      source,
      status: "baru",
      assignedUserId: user.id,
      nextFollowUpAt: nextFollowUp ? new Date(nextFollowUp) : null,
      notes,
    },
  });

  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "LEAD_CREATED",
    subjectType: "Lead",
    subjectId: lead.id,
    summary: `Lead baru dibuat: ${name} (${source}) — pemilik: ${user.name}`,
    meta: { source, phone },
  });
  await emitOutbox(db, {
    tenantId: user.tenantId,
    aggregateType: "Lead",
    aggregateId: lead.id,
    eventType: "LeadCreated",
    payload: { leadId: lead.id, source },
  });

  revalidatePath("/app/leads");
  revalidatePath("/app");
}

export async function ubahStatusLead(formData: FormData) {
  const user = await requireUser("leads");
  const id = Number(formData.get("id"));
  const next = String(formData.get("next"));

  const lead = await db.lead.findUnique({ where: { id } });
  if (!lead || lead.tenantId !== user.tenantId) redirect("/app/leads?err=tidak_ditemukan");
  if (!canTransition(LEAD_TRANSITIONS, lead.status, next)) redirect("/app/leads?err=transisi");

  const data: { status: string; convertedPilgrimId?: number; nextFollowUpAt?: Date | null } = { status: next };

  // Konversi lead → profil jamaah (satu identitas, tanpa input ulang)
  let pilgrimId: number | null = null;
  if (next === "konversi") {
    const pilgrim = await db.pilgrim.create({
      data: {
        tenantId: user.tenantId,
        fullName: lead.name,
        phone: lead.phone,
        email: lead.email,
        documents: {
          create: ["paspor", "foto_4x6", "ktp", "kartu_vaksin", "buku_manasik"].map((docType) => ({
            docType,
            status: "belum_ada",
          })),
        },
        consents: { create: { purposeCode: "pemrosesan_data", channel: "form" } },
      },
    });
    data.convertedPilgrimId = pilgrim.id;
    pilgrimId = pilgrim.id;
  }
  if (next === "dihubungi" || next === "kualifikasi") {
    const tanggalFollow = String(formData.get("nextFollowUp") ?? "") || null;
    data.nextFollowUpAt = tanggalFollow ? new Date(tanggalFollow) : null;
  }

  await db.$transaction(async (tx) => {
    await tx.lead.update({ where: { id: lead.id }, data });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: next === "konversi" ? "LEAD_CONVERTED" : "LEAD_STATUS_CHANGED",
      subjectType: "Lead",
      subjectId: lead.id,
      summary:
        next === "konversi"
          ? `Lead ${lead.name} dikonversi menjadi profil jamaah`
          : `Status lead ${lead.name} berubah: ${lead.status} → ${next}`,
      meta: { from: lead.status, to: next, pilgrimId },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "Lead",
      aggregateId: lead.id,
      eventType: next === "konversi" ? "LeadConverted" : "LeadStatusChanged",
      payload: { from: lead.status, to: next, pilgrimId },
    });
  });

  revalidatePath("/app/leads");
  revalidatePath("/app/jamaah");
  revalidatePath("/app");
}

export async function hapusFollowUp(formData: FormData) {
  // Penjadwalan ulang follow-up
  const user = await requireUser("leads");
  const id = Number(formData.get("id"));
  const tgl = String(formData.get("nextFollowUp") ?? "");
  const lead = await db.lead.findUnique({ where: { id } });
  if (!lead || lead.tenantId !== user.tenantId) redirect("/app/leads?err=tidak_ditemukan");
  await db.lead.update({
    where: { id },
    data: { nextFollowUpAt: tgl ? new Date(tgl) : null },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "LEAD_FOLLOWUP_SET",
    subjectType: "Lead",
    subjectId: id,
    summary: `Follow-up ${lead.name} dijadwalkan ${tgl || "—"} `,
  });
  revalidatePath("/app/leads");
}
