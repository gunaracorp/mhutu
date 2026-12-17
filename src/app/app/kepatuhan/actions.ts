"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

export async function ubahTugasKepatuhan(formData: FormData) {
  const user = await requireUser("kepatuhan");
  const id = Number(formData.get("itemId"));
  const next = String(formData.get("next"));
  if (!["terbuka", "selesai"].includes(next)) redirect("/app/kepatuhan?err=transisi");

  const item = await db.complianceItem.findUnique({ where: { id } });
  if (!item || item.tenantId !== user.tenantId) redirect("/app/kepatuhan?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.complianceItem.update({ where: { id }, data: { status: next } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: next === "selesai" ? "COMPLIANCE_TASK_DONE" : "COMPLIANCE_TASK_REOPENED",
      subjectType: "ComplianceItem",
      subjectId: id,
      summary: `Tugas kepatuhan "${item.title}" → ${next === "selesai" ? "selesai" : "dibuka kembali"}`,
    });
    if (next === "selesai") {
      await emitOutbox(tx, {
        tenantId: user.tenantId,
        aggregateType: "ComplianceItem",
        aggregateId: id,
        eventType: "ComplianceTaskCompleted",
        payload: { title: item.title, category: item.category },
      });
    }
  });

  revalidatePath("/app/kepatuhan");
  revalidatePath("/app");
}

export async function tambahTugasKepatuhan(formData: FormData) {
  const user = await requireUser("kepatuhan");
  const title = String(formData.get("title") ?? "").trim();
  if (!title) redirect("/app/kepatuhan?err=judul");
  const category = String(formData.get("category") ?? "legal");
  const dueDateRaw = String(formData.get("dueDate") ?? "");
  const ownerRole = String(formData.get("ownerRole") ?? "KEPATUHAN");

  const item = await db.complianceItem.create({
    data: {
      tenantId: user.tenantId,
      title,
      category,
      dueDate: dueDateRaw ? new Date(dueDateRaw) : null,
      status: "terbuka",
      ownerRole,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "COMPLIANCE_TASK_CREATED",
    subjectType: "ComplianceItem",
    subjectId: item.id,
    summary: `Tugas kepatuhan baru: ${title}`,
  });
  revalidatePath("/app/kepatuhan");
}
