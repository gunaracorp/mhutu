"use server";

// Aksi modul SOP — F046: dokumen prosedur berversi (draft → efektif → dicabut).
// Versi lama tidak pernah diedit; efektif baru otomatis supersede versi efektif lama.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

export async function tambahSop(formData: FormData) {
  const user = await requireUser("sop");
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const title = String(formData.get("title") ?? "").trim();
  const version = String(formData.get("version") ?? "").trim() || "v1.0";
  const summary = String(formData.get("summary") ?? "").trim();
  const ownerRole = String(formData.get("ownerRole") ?? "").trim() || null;
  if (!code || !title || !summary) redirect("/app/sop?err=isi");

  const ada = await db.sopDocument.findFirst({
    where: { tenantId: user.tenantId, code, version },
  });
  if (ada) redirect("/app/sop?err=versi_ada");

  await db.$transaction(async (tx) => {
    await tx.sopDocument.create({
      data: { tenantId: user.tenantId, code, title, version, summary, ownerRole, status: "draft" },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "SOP_DRAFTED",
      subjectType: "SopDocument", subjectId: `${code}@${version}`,
      summary: `SOP ${code} — ${title} versi ${version} dibuat sebagai draft`,
    });
  });
  revalidatePath("/app/sop");
  redirect("/app/sop");
}

export async function setujuiSop(formData: FormData) {
  const user = await requireUser("sop");
  const id = Number(formData.get("sopId"));
  if (!Number.isInteger(id)) redirect("/app/sop?err=isi");
  const sop = await db.sopDocument.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!sop) redirect("/app/sop?err=tidak_ditemukan");
  if (sop.status !== "draft") redirect("/app/sop?err=transisi");

  const tanggalEfektif = new Date();
  await db.$transaction(async (tx) => {
    // supersede versi efektif lama dengan code sama
    const lama = await tx.sopDocument.findFirst({
      where: { tenantId: user.tenantId, code: sop.code, status: "efektif", id: { not: sop.id } },
    });
    if (lama) {
      await tx.sopDocument.update({
        where: { id: lama.id },
        data: { status: "dicabut", supersededBy: `${sop.code}@${sop.version}` },
      });
    }
    await tx.sopDocument.update({
      where: { id: sop.id },
      data: { status: "efektif", effectiveFrom: tanggalEfektif },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "SOP_EFFECTIVE",
      subjectType: "SopDocument", subjectId: `${sop.code}@${sop.version}`,
      summary: `SOP ${sop.code}@${sop.version} efektif${lama ? ` — menggantikan ${lama.code}@${lama.version}` : ""}`,
      meta: { superseded: lama?.code ?? null },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "SopDocument", aggregateId: `${sop.code}@${sop.version}`,
      eventType: "SOP_EFFECTIVE", payload: { code: sop.code, version: sop.version },
    });
  });
  revalidatePath("/app/sop");
  redirect("/app/sop");
}

export async function cabutSop(formData: FormData) {
  const user = await requireUser("sop");
  const id = Number(formData.get("sopId"));
  if (!Number.isInteger(id)) redirect("/app/sop?err=isi");
  const sop = await db.sopDocument.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!sop) redirect("/app/sop?err=tidak_ditemukan");
  if (sop.status !== "efektif") redirect("/app/sop?err=transisi");

  await db.$transaction(async (tx) => {
    await tx.sopDocument.update({
      where: { id: sop.id },
      data: { status: "dicabut" },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "SOP_REVOKED",
      subjectType: "SopDocument", subjectId: `${sop.code}@${sop.version}`,
      summary: `SOP ${sop.code}@${sop.version} dicabut tanpa pengganti langsung`,
    });
  });
  revalidatePath("/app/sop");
  redirect("/app/sop");
}
