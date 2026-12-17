"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { label } from "@/lib/state";

const DOK_VALID = ["paspor", "foto_4x6", "ktp", "kartu_vaksin", "buku_manasik", "visa"];

export async function ubahDokumen(formData: FormData) {
  const user = await requireUser("jamaah");
  const docId = Number(formData.get("docId"));
  const next = String(formData.get("next"));

  const doc = await db.documentItem.findUnique({ where: { id: docId }, include: { pilgrim: true } });
  if (!doc || doc.pilgrim.tenantId !== user.tenantId) redirect("/app/jamaah?err=tidak_ditemukan");
  if (!["belum_ada", "diajukan", "terverifikasi", "ditolak"].includes(next)) redirect("/app/jamaah?err=transisi");

  // Role gate: verifikasi hanya oleh KEPATUHAN, OPERASIONAL, DIREKTUR
  const bolehVerifikasi = ["DIREKTUR", "OPERASIONAL", "KEPATUHAN"].includes(user.role);

  await db.$transaction(async (tx) => {
    await tx.documentItem.update({
      where: { id: docId },
      data: {
        status: next,
        verifiedAt: next === "terverifikasi" ? new Date() : null,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: next === "terverifikasi" ? "DOCUMENT_VERIFIED" : "DOCUMENT_STATUS_CHANGED",
      subjectType: "DocumentItem",
      subjectId: docId,
      summary: `Dokumen ${doc.docType} milik ${doc.pilgrim.fullName}: ${label(doc.status)} → ${label(next)}`,
      meta: { from: doc.status, to: next, verifikasiOleh: bolehVerifikasi },
    });
    if (next === "terverifikasi") {
      await emitOutbox(tx, {
        tenantId: user.tenantId,
        aggregateType: "Document",
        aggregateId: docId,
        eventType: "DocumentAvailable",
        payload: { pilgrimId: doc.pilgrimId, docType: doc.docType },
      });
    }
  });

  revalidatePath(`/app/jamaah/${doc.pilgrimId}`);
  revalidatePath("/app/jamaah");
}

export async function ajukanDokumen(formData: FormData) {
  const user = await requireUser("jamaah");
  const pilgrimId = Number(formData.get("pilgrimId"));
  const docType = String(formData.get("docType"));
  if (!DOK_VALID.includes(docType)) redirect(`/app/jamaah/${pilgrimId}?err=tipe`);

  const pilgrim = await db.pilgrim.findUnique({ where: { id: pilgrimId } });
  if (!pilgrim || pilgrim.tenantId !== user.tenantId) redirect("/app/jamaah?err=tidak_ditemukan");

  const existing = await db.documentItem.findFirst({ where: { pilgrimId, docType } });
  if (existing) {
    await db.documentItem.update({ where: { id: existing.id }, data: { status: "diajukan" } });
  } else {
    await db.documentItem.create({ data: { pilgrimId, docType, status: "diajukan" } });
  }
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "DOCUMENT_SUBMITTED",
    subjectType: "DocumentItem",
    subjectId: pilgrimId,
    summary: `${docType} diajukan untuk ${pilgrim.fullName} (menunggu verifikasi)`,
  });
  revalidatePath(`/app/jamaah/${pilgrimId}`);
}
