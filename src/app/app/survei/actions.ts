"use server";

// Aksi modul Survei — F027: jawaban kepuasan pasca-perjalanan + agregat deterministik.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

const SKALA = [1, 2, 3, 4, 5];

export async function tambahSurvey(formData: FormData) {
  const user = await requireUser("survei");
  const departureId = Number(formData.get("departureId"));
  const respondentName = String(formData.get("respondentName") ?? "").trim();
  const comment = String(formData.get("comment") ?? "").trim() || null;
  const q = {
    qAkomodasi: Number(formData.get("qAkomodasi")),
    qPemandu: Number(formData.get("qPemandu")),
    qTransportasi: Number(formData.get("qTransportasi")),
    qKonsumsi: Number(formData.get("qKonsumsi")),
    qKeseluruhan: Number(formData.get("qKeseluruhan")),
  };
  if (!Number.isInteger(departureId) || !respondentName) redirect("/app/survei?err=isi");
  for (const v of Object.values(q)) {
    if (!SKALA.includes(v)) redirect("/app/survei?err=skala");
  }
  const dep = await db.departure.findFirst({ where: { id: departureId, tenantId: user.tenantId } });
  if (!dep) redirect("/app/survei?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.surveyResponse.create({
      data: { tenantId: user.tenantId, departureId, respondentName, comment, ...q },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "SURVEY_RESPONSE_RECORDED",
      subjectType: "Departure", subjectId: dep.code,
      summary: `Survei dari ${respondentName} untuk ${dep.code} — keseluruhan ${q.qKeseluruhan}/5`,
      meta: q,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "SurveyResponse", aggregateId: dep.code,
      eventType: "SURVEY_RESPONSE_RECORDED", payload: { departureId, keseluruhan: q.qKeseluruhan },
    });
  });
  revalidatePath("/app/survei");
  redirect("/app/survei");
}
