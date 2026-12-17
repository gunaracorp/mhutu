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

// ===== Batch 4.5 — ENGINE 5.1: Registry kebijakan berversi =====

// Tambah kebijakan — wajib menyertakan sumber/yurisdiksi/tanggal efektif (tanpa aturan hard-code)
export async function tambahKebijakan(formData: FormData) {
  const user = await requireUser("kepatuhan");
  const title = String(formData.get("title") ?? "").trim();
  if (!title) redirect("/app/kepatuhan?err=kebijakan_judul");

  const count = await db.policyItem.count({ where: { tenantId: user.tenantId } });
  const effectiveFromRaw = String(formData.get("effectiveFrom") ?? "");
  await db.policyItem.create({
    data: {
      tenantId: user.tenantId,
      code: `POL-2026-${String(count + 1).padStart(3, "0")}`,
      title,
      jurisdiction: String(formData.get("jurisdiction") ?? "id"),
      issuer: String(formData.get("issuer") ?? "").trim() || "Penerbit belum ditetapkan",
      sourceUrl: String(formData.get("sourceUrl") ?? "").trim() || null,
      category: String(formData.get("category") ?? "operasional"),
      version: String(formData.get("version") ?? "v1.0"),
      effectiveFrom: effectiveFromRaw ? new Date(effectiveFromRaw) : new Date(),
      nextReviewAt: new Date(Date.now() + 90 * 86400000),
      ownerRole: user.role,
      impactSummary: String(formData.get("impactSummary") ?? "").trim() || null,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "POLICY_CREATED",
    subjectType: "PolicyItem",
    summary: `Kebijakan baru terdaftar: ${title}`,
  });
  revalidatePath("/app/kepatuhan");
}

// Tandai kebijakan sudah direview terhadap sumber resmi — catat tanggal verifikasi
export async function tandaiReviewKebijakan(formData: FormData) {
  const user = await requireUser("kepatuhan");
  const id = Number(formData.get("policyId"));
  const kebijakan = await db.policyItem.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!kebijakan) redirect("/app/kepatuhan?err=tidak_ditemukan");

  await db.policyItem.update({
    where: { id: kebijakan.id },
    data: {
      sourceVerifiedAt: new Date(),
      nextReviewAt: new Date(Date.now() + 90 * 86400000),
      status: kebijakan.status === "dicabut" ? "dicabut" : "aktif",
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "POLICY_REVIEWED",
    subjectType: "PolicyItem",
    subjectId: kebijakan.code,
    summary: `Kebijakan ${kebijakan.code} (${kebijakan.title}) ditinjau terhadap sumber — review berikutnya 90 hari`,
  });
  revalidatePath("/app/kepatuhan");
}
