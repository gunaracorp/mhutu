"use server";

// Batch 9 (ADR-043) — Rencana kerja tahunan explainable:
// target bulanan per produk + lensa PESTEL dengan bobot TERBUKA (Σ = 100 wajib).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { LENS_AKURAN } from "@/lib/erp9";

const PRODUK = ["umrah", "haji", "wisata_muslim", "layanan_lain"];

export async function buatRencana(formData: FormData) {
  const user = await requireUser("perencanaan");
  const year = Math.round(Number(formData.get("year") ?? 0) || 0);
  const title = String(formData.get("title") ?? "").trim();
  if (year < 2020 || year > 2100 || !title) redirect("/app/perencanaan?err=isi");
  const ada = await db.annualPlan.findUnique({ where: { tenantId_year: { tenantId: user.tenantId, year } } });
  if (ada) redirect("/app/perencanaan?err=sudah_ada");

  await db.$transaction(async (tx) => {
    await tx.annualPlan.create({ data: { tenantId: user.tenantId, year, title, createdByName: user.name } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PLAN_CREATED", subjectType: "AnnualPlan", subjectId: `PLAN-${year}`,
      summary: `Rencana kerja ${year} "${title}" dibuat (draft)`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "AnnualPlan", aggregateId: `PLAN-${year}`,
      eventType: "PLAN_CREATED", payload: { year, title },
    });
  });
  revalidatePath("/app/perencanaan");
  redirect("/app/perencanaan");
}

export async function simpanTarget(formData: FormData) {
  const user = await requireUser("perencanaan");
  const planId = Number(formData.get("planId"));
  const plan = await db.annualPlan.findFirst({ where: { id: planId, tenantId: user.tenantId } });
  if (!plan) redirect("/app/perencanaan?err=tidak_ditemukan");

  const rows: { month: number; productType: string; revenueTargetAmount: number; pilgrimTargetQty: number }[] = [];
  for (let m = 1; m <= 12; m++) {
    for (const p of PRODUK) {
      const rev = Math.round(Number(formData.get(`rev_${m}_${p}`) ?? 0) || 0);
      const qty = Math.round(Number(formData.get(`qty_${m}_${p}`) ?? 0) || 0);
      if (rev > 0 || qty > 0) rows.push({ month: m, productType: p, revenueTargetAmount: rev, pilgrimTargetQty: qty });
    }
  }
  if (rows.length === 0) redirect("/app/perencanaan?err=tanpa_baris");

  await db.$transaction(async (tx) => {
    await tx.annualPlanTarget.deleteMany({ where: { planId } });
    await tx.annualPlanTarget.createMany({ data: rows.map((r) => ({ ...r, planId })) });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PLAN_TARGETS_SET", subjectType: "AnnualPlan", subjectId: `PLAN-${plan.year}`,
      summary: `Target ${plan.year}: ${rows.length} sel bulan×produk (rev total Rp ${rows.reduce((s, r) => s + r.revenueTargetAmount, 0).toLocaleString("id-ID")})`,
      meta: { year: plan.year, sel: rows.length },
    });
  });
  revalidatePath("/app/perencanaan");
  redirect("/app/perencanaan");
}

// Lensa PESTEL — bobot TERBUKA wajib Σ = 100 (divalidasi server, bukan rahasia industri).
export async function simpanLensa(formData: FormData) {
  const user = await requireUser("perencanaan");
  const planId = Number(formData.get("planId"));
  const plan = await db.annualPlan.findFirst({ where: { id: planId, tenantId: user.tenantId } });
  if (!plan) redirect("/app/perencanaan?err=tidak_ditemukan");

  const rows: { category: string; weight: number; score: number; note?: string }[] = [];
  for (const cat of LENS_AKURAN) {
    const weight = Math.round(Number(formData.get(`w_${cat}`) ?? 0) || 0);
    const score = Math.round(Number(formData.get(`s_${cat}`) ?? 0) || 0);
    const note = String(formData.get(`n_${cat}`) ?? "").trim() || undefined;
    if (weight > 0 && score >= 1 && score <= 5) rows.push({ category: cat, weight, score, note });
  }
  const totalWeight = rows.reduce((s, r) => s + r.weight, 0);
  if (rows.length === 0) redirect("/app/perencanaan?err=tanpa_baris");
  if (totalWeight !== 100) redirect("/app/perencanaan?err=bobot");

  await db.$transaction(async (tx) => {
    await tx.annualPlanLens.deleteMany({ where: { planId } });
    await tx.annualPlanLens.createMany({ data: rows.map((r) => ({ ...r, planId })) });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PLAN_LENS_SET", subjectType: "AnnualPlan", subjectId: `PLAN-${plan.year}`,
      summary: `Lensa PESTEL ${plan.year}: ${rows.length} kategori, Σ bobot = ${totalWeight} (wajib 100)`,
      meta: { year: plan.year, bobot: totalWeight },
    });
  });
  revalidatePath("/app/perencanaan");
  redirect("/app/perencanaan");
}

export async function ubahStatusRencana(formData: FormData) {
  const user = await requireUser("perencanaan");
  const planId = Number(formData.get("planId"));
  const status = String(formData.get("status") ?? ""); // aktif | arsip | draft
  if (!Number.isInteger(planId) || !["draft", "aktif", "arsip"].includes(status)) redirect("/app/perencanaan?err=isi");
  const plan = await db.annualPlan.findFirst({ where: { id: planId, tenantId: user.tenantId } });
  if (!plan) redirect("/app/perencanaan?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    if (status === "aktif") {
      // Hanya satu plan aktif per tenant.
      await tx.annualPlan.updateMany({ where: { tenantId: user.tenantId, status: "aktif" }, data: { status: "arsip" } });
    }
    await tx.annualPlan.update({ where: { id: plan.id }, data: { status } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PLAN_STATUS", subjectType: "AnnualPlan", subjectId: `PLAN-${plan.year}`,
      summary: `Rencana ${plan.year} → ${status}`,
    });
  });
  revalidatePath("/app/perencanaan");
  redirect("/app/perencanaan");
}
