"use server";

// Batch 9 (ADR-038) — Registrasi aset tetap + run penyusutan bulanan.
// Run unik per (tenant, periode); jurnal DR 5-5400 Beban Penyusutan / CR 1-1400 Akumulasi.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";
import { penyusutanBulanan, asetIkutRun } from "@/lib/erp9";

export async function daftarAset(formData: FormData) {
  const user = await requireUser("aset");
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();
  const category = String(formData.get("category") ?? "peralatan");
  const acquiredAt = String(formData.get("acquiredAt") ?? "").trim();
  const costAmount = Math.round(Number(formData.get("costAmount") ?? 0) || 0);
  const salvageAmount = Math.round(Number(formData.get("salvageAmount") ?? 0) || 0);
  const usefulLifeMonths = Math.round(Number(formData.get("usefulLifeMonths") ?? 0) || 0);
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!code || !name || !acquiredAt) redirect("/app/aset?err=isi");

  let monthlyAmount = 0;
  try {
    monthlyAmount = penyusutanBulanan(costAmount, salvageAmount, usefulLifeMonths);
  } catch {
    redirect("/app/aset?err=nilai");
  }

  const ada = await db.fixedAsset.findFirst({ where: { tenantId: user.tenantId, code } });
  if (ada) redirect("/app/aset?err=kode_ada");

  await db.$transaction(async (tx) => {
    await tx.fixedAsset.create({
      data: {
        tenantId: user.tenantId, code, name, category,
        acquiredAt: new Date(acquiredAt),
        costAmount, salvageAmount, usefulLifeMonths, monthlyAmount, note,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "FIXED_ASSET_ADDED", subjectType: "FixedAsset", subjectId: code,
      summary: `Aset tetap ${name} (${code}) terdaftar — penyusutan Rp ${monthlyAmount.toLocaleString("id-ID")}/bulan`,
      meta: { code, costAmount, salvageAmount, usefulLifeMonths, monthlyAmount },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "FixedAsset", aggregateId: code,
      eventType: "FIXED_ASSET_ADDED", payload: { code, monthlyAmount },
    });
  });
  revalidatePath("/app/aset");
  redirect("/app/aset");
}

// Run penyusutan periode (YYYY-MM): sekali saja, jurnal berimbang, immutable.
export async function jalankanPenyusutan(formData: FormData) {
  const user = await requireUser("aset");
  const period = String(formData.get("period") ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(period)) redirect("/app/aset?err=periode");
  const m = Number(period.split("-")[1]);
  if (m < 1 || m > 12) redirect("/app/aset?err=periode");

  const sudah = await db.depreciationRun.findUnique({
    where: { tenantId_period: { tenantId: user.tenantId, period } },
  });
  if (sudah) redirect("/app/aset?err=sudah_ada");

  const aset = await db.fixedAsset.findMany({ where: { tenantId: user.tenantId } });
  const ikut = aset.filter((a) => {
    try {
      return asetIkutRun({ acquiredAt: a.acquiredAt, status: a.status }, period);
    } catch {
      return false;
    }
  });
  const totalAmount = ikut.reduce((s, a) => s + a.monthlyAmount, 0);
  if (ikut.length === 0 || totalAmount <= 0) redirect("/app/aset?err=tanpa_aset");

  const nomor = await db.$transaction(async (tx) => {
    const jurnal = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Penyusutan aset tetap periode ${period} (${ikut.length} aset)`,
      source: "DEPRECIATION",
      refType: "DepreciationRun",
      refId: period,
      lines: [
        { accountCode: "5-5400", debit: totalAmount },
        { accountCode: "1-1400", credit: totalAmount },
      ],
    });
    await tx.depreciationRun.create({
      data: {
        tenantId: user.tenantId, period, totalAmount,
        assetCount: ikut.length, journalNumber: jurnal, createdByName: user.name,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "DEPRECIATION_RUN", subjectType: "DepreciationRun", subjectId: period,
      summary: `Penyusutan ${period}: ${ikut.length} aset, total Rp ${totalAmount.toLocaleString("id-ID")} — jurnal ${jurnal}`,
      meta: { period, assetCount: ikut.length, totalAmount, jurnal },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "DepreciationRun", aggregateId: period,
      eventType: "DEPRECIATION_POSTED", payload: { period, totalAmount, jurnal },
    });
    return jurnal;
  });

  revalidatePath("/app/aset");
  redirect(`/app/aset?ok=${encodeURIComponent(`${period}|${nomor}`)}`);
}

// Hapuskan aset (berhenti ikut run berikutnya — baris lama tidak diubah selain status).
export async function hapuskanAset(formData: FormData) {
  const user = await requireUser("aset");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) redirect("/app/aset?err=isi");
  const aset = await db.fixedAsset.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!aset) redirect("/app/aset?err=tidak_ditemukan");
  if (aset.status === "dihapuskan") redirect("/app/aset?err=status_final");

  await db.$transaction(async (tx) => {
    await tx.fixedAsset.update({ where: { id: aset.id }, data: { status: "dihapuskan" } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "FIXED_ASSET_RETIRED", subjectType: "FixedAsset", subjectId: aset.code,
      summary: `Aset ${aset.name} (${aset.code}) dihapuskan — berhenti didepresiasi`,
    });
  });
  revalidatePath("/app/aset");
  redirect("/app/aset");
}
