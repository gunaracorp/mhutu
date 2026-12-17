"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { CASE_TRANSITIONS } from "@/lib/state";

function str(fd: FormData, k: string): string {
  return String(fd.get(k) ?? "").trim();
}

// Buka kasus baru — insiden/komplain/dokumen darurat/kehilangan/dispute vendor (ADR-015)
export async function bukaKasus(fd: FormData) {
  const user = await requireUser("kasus");
  const title = str(fd, "title");
  if (!title) redirect("/app/kasus?err=judul");

  const count = await db.caseFile.count({ where: { tenantId: user.tenantId } });
  const number = `CASE-2026-${String(count + 1).padStart(4, "0")}`;
  const kasus = await db.caseFile.create({
    data: {
      tenantId: user.tenantId,
      number,
      caseType: str(fd, "caseType") || "komplain",
      title,
      priority: str(fd, "priority") || "sedang",
      ownerRole: str(fd, "ownerRole") || user.role,
      refType: str(fd, "refType") || null,
      refPublicId: str(fd, "refPublicId") || null,
    },
  });
  await db.caseUpdate.create({
    data: {
      caseId: kasus.id,
      actorName: user.name,
      actorRole: user.role,
      note: "Kasus dibuka.",
      evidenceNote: str(fd, "evidenceNote") || null,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "CASE_OPENED",
    subjectType: "CaseFile",
    subjectId: number,
    summary: `Kasus ${number} dibuka: ${title} (${str(fd, "caseType") || "komplain"}, prioritas ${str(fd, "priority") || "sedang"})`,
  });
  revalidatePath("/app/kasus");
}

// Tambah pembaruan kasus — append-only, tersambung audit trail
export async function tambahPembaruan(fd: FormData) {
  const user = await requireUser("kasus");
  const caseId = Number(fd.get("caseId"));
  const note = str(fd, "note");
  if (!note) redirect("/app/kasus?err=catatan");

  const kasus = await db.caseFile.findFirst({ where: { id: caseId, tenantId: user.tenantId } });
  if (!kasus) redirect("/app/kasus?err=form");

  await db.caseUpdate.create({
    data: {
      caseId: kasus.id,
      actorName: user.name,
      actorRole: user.role,
      note,
      evidenceNote: str(fd, "evidenceNote") || null,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "CASE_UPDATED",
    subjectType: "CaseFile",
    subjectId: kasus.number,
    summary: `Pembaruan kasus ${kasus.number}: ${note.slice(0, 80)}${note.length > 80 ? "…" : ""}`,
  });
  revalidatePath("/app/kasus");
}

// Transisi status kasus — hanya lewat state machine; ditutup wajib resolusi
export async function ubahStatusKasus(fd: FormData) {
  const user = await requireUser("kasus");
  const caseId = Number(fd.get("caseId"));
  const next = str(fd, "next");
  const resolution = str(fd, "resolution");

  const kasus = await db.caseFile.findFirst({ where: { id: caseId, tenantId: user.tenantId } });
  if (!kasus) redirect("/app/kasus?err=form");
  if (!(CASE_TRANSITIONS[kasus.status] ?? []).includes(next)) redirect("/app/kasus?err=transisi");
  if (next === "ditutup" && !resolution && !kasus.resolution) redirect("/app/kasus?err=resolusi");

  await db.caseFile.update({
    where: { id: kasus.id },
    data: {
      status: next,
      resolution: resolution || kasus.resolution,
      closedAt: next === "ditutup" ? new Date() : kasus.closedAt,
    },
  });
  await db.caseUpdate.create({
    data: {
      caseId: kasus.id,
      actorName: user.name,
      actorRole: user.role,
      note: `Status: ${kasus.status} → ${next}${resolution ? ` · resolusi: ${resolution}` : ""}`,
    },
  });
  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "CASE_STATUS_CHANGED",
    subjectType: "CaseFile",
    subjectId: kasus.number,
    summary: `Kasus ${kasus.number}: ${kasus.status} → ${next}${resolution ? ` — ${resolution}` : ""}`,
    meta: { from: kasus.status, to: next },
  });
  revalidatePath("/app/kasus");
}
