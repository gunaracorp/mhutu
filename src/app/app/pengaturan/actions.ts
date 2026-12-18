"use server";

// Aksi modul Pengaturan — F003 (config berversi) + F051 (onboarding).
// Semua aksi: cek peran, mutasi tenant-scoped, audit + outbox atomik.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";

// Tambah VERSI BARU untuk satu kunci konfigurasi (versi lama tidak pernah diedit).
export async function tambahVersiConfig(formData: FormData) {
  const user = await requireUser("pengaturan");
  const key = String(formData.get("key") ?? "").trim();
  const value = String(formData.get("value") ?? "").trim();
  const valueType = String(formData.get("valueType") ?? "text");
  const effectiveFromRaw = String(formData.get("effectiveFrom") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!key || !value) redirect("/app/pengaturan?err=isi");
  if (valueType === "int" && !/^-?\d+$/.test(value)) redirect("/app/pengaturan?err=int");
  if (valueType === "bool" && !["true", "false"].includes(value)) redirect("/app/pengaturan?err=bool");

  const effectiveFrom = effectiveFromRaw ? new Date(effectiveFromRaw) : new Date();
  const last = await db.configItem.findFirst({
    where: { tenantId: user.tenantId, key },
    orderBy: { version: "desc" },
  });
  const versiBaru = (last?.version ?? 0) + 1;

  await db.$transaction(async (tx) => {
    await tx.configItem.create({
      data: {
        tenantId: user.tenantId, key, value, valueType,
        version: versiBaru, effectiveFrom, note,
        updatedByName: user.name,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "CONFIG_VERSION_ADDED",
      subjectType: "ConfigItem", subjectId: `${key}@v${versiBaru}`,
      summary: `Konfigurasi ${key} versi ${versiBaru} = ${value} (efektif ${effectiveFrom.toISOString().slice(0, 10)})`,
      meta: { key, value, version: versiBaru },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "ConfigItem", aggregateId: `${key}@v${versiBaru}`,
      eventType: "CONFIG_VERSION_ADDED", payload: { key, value, version: versiBaru },
    });
  });
  revalidatePath("/app/pengaturan");
  redirect("/app/pengaturan");
}

// F051 — tandai langkah onboarding selesai/belum.
export async function tandaiOnboarding(formData: FormData) {
  const user = await requireUser("pengaturan");
  const id = Number(formData.get("taskId"));
  const done = String(formData.get("done")) === "1";
  if (!Number.isInteger(id)) redirect("/app/pengaturan?err=isi");

  const task = await db.onboardingTask.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!task) redirect("/app/pengaturan?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.onboardingTask.update({
      where: { id: task.id },
      data: { done, doneAt: done ? new Date() : null, doneBy: done ? user.name : null },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: done ? "ONBOARDING_DONE" : "ONBOARDING_REOPENED",
      subjectType: "OnboardingTask", subjectId: task.code,
      summary: `${done ? "Selesai" : "Dibuka ulang"}: ${task.title}`,
    });
  });
  revalidatePath("/app/pengaturan");
  redirect("/app/pengaturan");
}
