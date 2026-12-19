"use server";

// Batch 9 (ADR-041) — HRIS privacy-first: karyawan, presensi, cuti, skrining
// kandidat (fairness guard), payroll draft→posted (jurnal berimbang, immutable).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";
import { hitungPayrollItem, hariCutiInklusif, skoringKandidat } from "@/lib/erp9";

// ===== Karyawan =====
export async function tambahKaryawan(formData: FormData) {
  const user = await requireUser("hris");
  const employeeNo = String(formData.get("employeeNo") ?? "").trim().toUpperCase();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const position = String(formData.get("position") ?? "").trim();
  const department = String(formData.get("department") ?? "operasional");
  const employmentType = String(formData.get("employmentType") ?? "tetap");
  const joinDate = String(formData.get("joinDate") ?? "").trim();
  const baseSalaryAmount = Math.round(Number(formData.get("baseSalaryAmount") ?? 0) || 0);
  const pph21TerBps = Math.round(Number(formData.get("pph21TerBps") ?? 0) || 0);
  const bankAccountMasked = String(formData.get("bankAccountMasked") ?? "").trim() || null;
  const npwpMasked = String(formData.get("npwpMasked") ?? "").trim() || null;
  if (!employeeNo || !fullName || !position || !joinDate) redirect("/app/hris?err=isi");
  if (baseSalaryAmount < 0 || pph21TerBps < 0 || pph21TerBps > 10000) redirect("/app/hris?err=nilai");

  const ada = await db.employee.findFirst({ where: { tenantId: user.tenantId, employeeNo } });
  if (ada) redirect("/app/hris?err=kode_ada");

  await db.$transaction(async (tx) => {
    await tx.employee.create({
      data: {
        tenantId: user.tenantId, employeeNo, fullName, position, department,
        employmentType, joinDate: new Date(joinDate), baseSalaryAmount, pph21TerBps,
        bankAccountMasked, npwpMasked,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "EMPLOYEE_ADDED", subjectType: "Employee", subjectId: employeeNo,
      summary: `Karyawan ${fullName} (${employeeNo}, ${position}) terdaftar`,
      meta: { employeeNo, department, employmentType },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "Employee", aggregateId: employeeNo,
      eventType: "EMPLOYEE_ADDED", payload: { employeeNo, fullName },
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

// ===== Presensi (tanpa GPS wajib — lokasi bebas-teks + consent eksplisit) =====
export async function catatPresensi(formData: FormData) {
  const user = await requireUser("hris");
  const employeeId = Number(formData.get("employeeId"));
  const jenis = String(formData.get("jenis") ?? "in"); // in | out
  const dateStr = String(formData.get("dateStr") ?? "").trim() || new Date().toISOString().slice(0, 10);
  const method = String(formData.get("method") ?? "manual") === "QR" ? "QR" : "manual";
  const locationNote = String(formData.get("locationNote") ?? "").trim() || null;
  const locationConsent = String(formData.get("locationConsent") ?? "") === "on";
  if (!Number.isInteger(employeeId)) redirect("/app/hris?err=isi");
  if (locationNote && !locationConsent) redirect("/app/hris?err=consent");

  const emp = await db.employee.findFirst({ where: { id: employeeId, tenantId: user.tenantId } });
  if (!emp) redirect("/app/hris?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    const rec = await tx.attendanceRecord.findUnique({
      where: { tenantId_employeeId_dateStr: { tenantId: user.tenantId, employeeId, dateStr } },
    });
    const waktu = new Date();
    if (!rec) {
      await tx.attendanceRecord.create({
        data: {
          tenantId: user.tenantId, employeeId, dateStr,
          checkInAt: jenis === "in" ? waktu : null,
          checkOutAt: jenis === "out" ? waktu : null,
          method, locationNote, locationConsent,
        },
      });
    } else {
      await tx.attendanceRecord.update({
        where: { id: rec.id },
        data: {
          checkInAt: rec.checkInAt ?? (jenis === "in" ? waktu : null),
          checkOutAt: jenis === "out" ? waktu : rec.checkOutAt,
          method, locationNote: locationNote ?? rec.locationNote,
          locationConsent: rec.locationConsent || locationConsent,
        },
      });
    }
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "ATTENDANCE_RECORDED", subjectType: "Employee", subjectId: emp.employeeNo,
      summary: `Presensi ${emp.fullName} ${dateStr} — ${jenis === "in" ? "masuk" : "pulang"} (${method})${locationNote && locationConsent ? ` @ ${locationNote}` : ""}`,
      meta: { employeeId, dateStr, jenis, method },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "AttendanceRecord", aggregateId: `${employeeId}-${dateStr}`,
      eventType: "ATTENDANCE_RECORDED", payload: { employeeId, dateStr, jenis },
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

// ===== Cuti =====
export async function ajukanCuti(formData: FormData) {
  const user = await requireUser("hris");
  const employeeId = Number(formData.get("employeeId"));
  const kind = String(formData.get("kind") ?? "tahunan");
  const startDate = String(formData.get("startDate") ?? "").trim();
  const endDate = String(formData.get("endDate") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!Number.isInteger(employeeId) || !startDate || !endDate) redirect("/app/hris?err=isi");

  const emp = await db.employee.findFirst({ where: { id: employeeId, tenantId: user.tenantId } });
  if (!emp) redirect("/app/hris?err=tidak_ditemukan");

  let days = 0;
  try {
    days = hariCutiInklusif(new Date(startDate), new Date(endDate));
  } catch {
    redirect("/app/hris?err=tanggal");
  }

  await db.$transaction(async (tx) => {
    await tx.leaveRequest.create({
      data: {
        tenantId: user.tenantId, employeeId, kind,
        startDate: new Date(startDate), endDate: new Date(endDate), days, note,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "LEAVE_REQUESTED", subjectType: "Employee", subjectId: emp.employeeNo,
      summary: `Cuti ${kind} ${emp.fullName}: ${days} hari (${startDate} s/d ${endDate})`,
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "LeaveRequest", aggregateId: `${employeeId}`,
      eventType: "LEAVE_REQUESTED", payload: { employeeId, kind, days },
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

export async function putuskanCuti(formData: FormData) {
  const user = await requireUser("hris");
  const id = Number(formData.get("id"));
  const keputusan = String(formData.get("keputusan") ?? ""); // disetujui | ditolak
  if (!Number.isInteger(id) || !["disetujui", "ditolak"].includes(keputusan)) redirect("/app/hris?err=isi");
  const cuti = await db.leaveRequest.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!cuti) redirect("/app/hris?err=tidak_ditemukan");
  if (cuti.status !== "menunggu") redirect("/app/hris?err=status_final");

  await db.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id: cuti.id },
      data: { status: keputusan, approvedByName: user.name, approvedRole: user.role },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "LEAVE_DECIDED", subjectType: "LeaveRequest", subjectId: String(cuti.id),
      summary: `Cuti #${cuti.id} ${keputusan} oleh ${user.name} (${user.role})`,
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

// ===== Payroll: buat draft / posting (immutable + jurnal berimbang) =====
export async function buatPayroll(formData: FormData) {
  const user = await requireUser("hris");
  if (!canSeeMoney(user.role)) redirect("/app/hris?err=rbac");
  const period = String(formData.get("period") ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(period)) redirect("/app/hris?err=periode");
  const sudah = await db.payrollRun.findUnique({ where: { tenantId_period: { tenantId: user.tenantId, period } } });
  if (sudah) redirect("/app/hris?err=sudah_ada");

  const karyawan = await db.employee.findMany({ where: { tenantId: user.tenantId, status: "aktif" } });
  if (karyawan.length === 0) redirect("/app/hris?err=tanpa_karyawan");

  const items = karyawan.map((k) => {
    const allowance = Math.round(Number(formData.get(`allow_${k.id}`) ?? 0) || 0);
    const deduction = Math.round(Number(formData.get(`ded_${k.id}`) ?? 0) || 0);
    const item = hitungPayrollItem({
      baseAmount: k.baseSalaryAmount, allowanceAmount: allowance, deductionAmount: deduction, terBps: k.pph21TerBps,
    });
    return { employeeId: k.id, ...item };
  });

  const grossTotal = items.reduce((s, i) => s + i.baseAmount + i.allowanceAmount, 0);
  const deductionTotal = items.reduce((s, i) => s + i.deductionAmount, 0);
  const pphTotal = items.reduce((s, i) => s + i.pph21Amount, 0);
  const netTotal = items.reduce((s, i) => s + i.netAmount, 0);

  await db.$transaction(async (tx) => {
    await tx.payrollRun.create({
      data: {
        tenantId: user.tenantId, period, status: "draft",
        employeeCount: items.length, grossTotal, deductionTotal, pphTotal, netTotal, createdByName: user.name,
        items: { create: items },
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PAYROLL_DRAFT", subjectType: "PayrollRun", subjectId: period,
      summary: `Draft payroll ${period}: ${items.length} karyawan, bruto Rp ${grossTotal.toLocaleString("id-ID")}, potongan Rp ${deductionTotal.toLocaleString("id-ID")}, neto Rp ${netTotal.toLocaleString("id-ID")}`,
      meta: { period, employeeCount: items.length, grossTotal, deductionTotal, netTotal },
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

export async function postingPayroll(formData: FormData) {
  const user = await requireUser("hris");
  if (!canSeeMoney(user.role)) redirect("/app/hris?err=rbac");
  const id = Number(formData.get("id"));
  const run = await db.payrollRun.findFirst({
    where: { id, tenantId: user.tenantId },
    include: { items: true },
  });
  if (!run) redirect("/app/hris?err=tidak_ditemukan");
  if (run.status === "posted") redirect("/app/hris?err=status_final");
  if (run.items.length === 0) redirect("/app/hris?err=tanpa_karyawan");

  const nomor = await db.$transaction(async (tx) => {
    // DR 5-5500 Beban Gaji (bruto) / CR 2-2500 Utang PPh 21 / CR 1-1000 Kas (neto).
    const jurnal = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Payroll ${run.period} — ${run.employeeCount} karyawan`,
      source: "PAYROLL",
      refType: "PayrollRun",
      refId: run.publicId,
      lines: [
        { accountCode: "5-5500", debit: run.grossTotal },
        { accountCode: "2-2500", credit: run.pphTotal },
        ...(run.deductionTotal > 0 ? [{ accountCode: "2-2600", credit: run.deductionTotal }] : []),
        { accountCode: "1-1000", credit: run.netTotal },
      ],
    });
    await tx.payrollRun.update({ where: { id: run.id }, data: { status: "posted", journalNumber: jurnal } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PAYROLL_POSTED", subjectType: "PayrollRun", subjectId: run.publicId,
      summary: `Payroll ${run.period} diposting — jurnal ${jurnal} (DR 5-5500 ${run.grossTotal} / CR 2-2500 ${run.pphTotal} + CR 2-2600 ${run.deductionTotal} + CR 1-1000 ${run.netTotal})`,
      meta: { period: run.period, jurnal, grossTotal: run.grossTotal, deductionTotal: run.deductionTotal, pphTotal: run.pphTotal, netTotal: run.netTotal },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "PayrollRun", aggregateId: run.publicId,
      eventType: "PAYROLL_POSTED", payload: { period: run.period, jurnal },
    });
    return jurnal;
  });

  revalidatePath("/app/hris");
  redirect(`/app/hris?ok=${encodeURIComponent(`${run.period}|${nomor}`)}`);
}

// ===== Rekrutmen: skrining deterministik (fairness guard) =====
export async function tambahKandidat(formData: FormData) {
  const user = await requireUser("hris");
  const name = String(formData.get("name") ?? "").trim();
  const position = String(formData.get("position") ?? "").trim();
  const yearsExperience = Math.round(Number(formData.get("yearsExperience") ?? 0) || 0);
  const certifications = String(formData.get("certifications") ?? "").trim() || null;
  const languageSkill = String(formData.get("languageSkill") ?? "").trim() || null;
  if (!name || !position) redirect("/app/hris?err=isi");
  if (yearsExperience < 0 || yearsExperience > 60) redirect("/app/hris?err=nilai");

  const langs = (languageSkill ?? "").split(",").map((s) => s.trim().toLowerCase()).filter((s) => ["ar", "en"].includes(s));
  const certs = (certifications ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  // Skoring hanya memakai atribut pekerjaan — fairness guard di lib menolak atribut sensitif.
  const hasil = skoringKandidat({ yearsExperience, certifications: certs, languages: langs });

  await db.$transaction(async (tx) => {
    await tx.jobCandidate.create({
      data: {
        tenantId: user.tenantId, name, position, yearsExperience,
        certifications, languageSkill,
        screeningScore: hasil.skor,
        screeningDetail: hasil.faktor.map((f) => `${f.nama} +${f.poin} (${f.detail})`).join(" | "),
        status: "screening",
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "CANDIDATE_SCREENED", subjectType: "JobCandidate", subjectId: name,
      summary: `Kandidat ${name} (${position}) skor ${hasil.skor}/100 — hanya atribut pekerjaan, keputusan tetap manusia`,
      meta: { position, skor: hasil.skor },
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}

export async function putuskanKandidat(formData: FormData) {
  const user = await requireUser("hris");
  const id = Number(formData.get("id"));
  const keputusan = String(formData.get("keputusan") ?? ""); // diterima | ditolak | interview
  if (!Number.isInteger(id) || !["diterima", "ditolak", "interview"].includes(keputusan)) redirect("/app/hris?err=isi");
  const cand = await db.jobCandidate.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!cand) redirect("/app/hris?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.jobCandidate.update({
      where: { id: cand.id },
      data: { status: keputusan, decidedByName: user.name, decidedAt: new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "CANDIDATE_DECIDED", subjectType: "JobCandidate", subjectId: cand.name,
      summary: `Kandidat ${cand.name} → ${keputusan} (keputusan manusia, skor hanya alat bantu)`,
    });
  });
  revalidatePath("/app/hris");
  redirect("/app/hris");
}
