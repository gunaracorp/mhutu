"use server";

import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { tanyaData, type Jawaban } from "@/lib/tanya";

export type TanyaState = { pertanyaan: string; hasil: Jawaban | null; error?: string };

// Ask MHUTU — read-only, deterministik, role-scoped. Percobaan ditolak peran dicatat di audit.
export async function ajukanPertanyaan(_prev: TanyaState, formData: FormData): Promise<TanyaState> {
  const user = await requireUser("tanya");
  const pertanyaan = String(formData.get("pertanyaan") ?? "").trim().slice(0, 300);
  if (!pertanyaan) return { pertanyaan: "", hasil: null, error: "Tulis pertanyaan terlebih dahulu." };

  const hasil = await tanyaData(user.tenantId, user.role, pertanyaan);
  if (hasil.ditolakPeran || hasil.intent === null) {
    await logAudit(db, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "ASK_DATA_REFUSED",
      subjectType: "AskData",
      summary: `Tanya data ditolak/abstain: "${pertanyaan.slice(0, 100)}" (${hasil.ditolakPeran ? "peran tidak berwenang" : "intent tidak dikenal"})`,
    });
  }
  return { pertanyaan, hasil };
}

// ============================================================================
// Batch 5 — F048: usulan tindakan (action draft) dengan persetujuan manusia.
// Mesin aturan deterministik (lib/tindakan) mengusulkan; EKSEKUSI hanya setelah
// disetujui DIREKTUR. Tidak ada LLM di jalur ini.
// ============================================================================
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { emitOutbox } from "@/lib/audit";
import { ACTION_TRANSITIONS } from "@/lib/state";
import { jalankanAturan } from "@/lib/tindakan";

// Generate usulan baru dari mesin aturan (dedupe: draft berstatus aktif per ruleCode+judul).
export async function usulkanTindakan() {
  const user = await requireUser("tanya");
  const hasil = await jalankanAturan(db, user.tenantId);
  const aktif = await db.actionDraft.findMany({
    where: { tenantId: user.tenantId, status: { in: ["diusulkan", "disetujui"] } },
    select: { ruleCode: true, title: true },
  });
  const sudah = new Set(aktif.map((a) => `${a.ruleCode}|${a.title}`));
  const baru = hasil.filter((h) => !sudah.has(`${h.ruleCode}|${h.title}`));

  await db.$transaction(async (tx) => {
    for (const h of baru) {
      await tx.actionDraft.create({
        data: {
          tenantId: user.tenantId,
          ruleCode: h.ruleCode,
          title: h.title,
          rationale: h.rationale,
          payloadJson: JSON.stringify(h.payload),
        },
      });
    }
    if (baru.length > 0) {
      await logAudit(tx, {
        tenantId: user.tenantId,
        actorName: user.name, actorRole: user.role,
        actionCode: "ACTION_DRAFT_GENERATED",
        subjectType: "ActionDraft", subjectId: null,
        summary: `Mesin aturan mengusulkan ${baru.length} tindakan (${baru.map((b) => b.ruleCode).join(", ")}) — menunggu persetujuan manusia`,
        meta: { count: baru.length, rules: baru.map((b) => b.ruleCode) },
      });
    }
  });
  revalidatePath("/app/tanya");
  redirect("/app/tanya");
}

// Setujui (DIREKTUR saja) — menandai siap eksekusi.
export async function setujuiTindakan(formData: FormData) {
  const user = await requireUser("tanya");
  const id = Number(formData.get("draftId"));
  const draft = await db.actionDraft.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!draft) redirect("/app/tanya?err=adr_tidak");
  if (!(ACTION_TRANSITIONS[draft.status] ?? []).includes("disetujui")) redirect("/app/tanya?err=adr_transisi");
  if (user.role !== "DIREKTUR") redirect("/app/tanya?err=adr_peran");

  await db.$transaction(async (tx) => {
    await tx.actionDraft.update({
      where: { id: draft.id },
      data: { status: "disetujui", decidedByName: user.name, decidedAt: new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "ACTION_DRAFT_APPROVED",
      subjectType: "ActionDraft", subjectId: String(draft.id),
      summary: `Usulan "${draft.title}" disetujui (${draft.ruleCode}) — siap dieksekusi`,
    });
  });
  revalidatePath("/app/tanya");
  redirect("/app/tanya");
}

// Tolak — berhenti di sini (teraudit).
export async function tolakTindakan(formData: FormData) {
  const user = await requireUser("tanya");
  const id = Number(formData.get("draftId"));
  const draft = await db.actionDraft.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!draft) redirect("/app/tanya?err=adr_tidak");
  if (!(ACTION_TRANSITIONS[draft.status] ?? []).includes("ditolak")) redirect("/app/tanya?err=adr_transisi");

  await db.$transaction(async (tx) => {
    await tx.actionDraft.update({
      where: { id: draft.id },
      data: { status: "ditolak", decidedByName: user.name, decidedAt: new Date() },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "ACTION_DRAFT_REJECTED",
      subjectType: "ActionDraft", subjectId: String(draft.id),
      summary: `Usulan "${draft.title}" ditolak oleh ${user.role}`,
    });
  });
  revalidatePath("/app/tanya");
  redirect("/app/tanya");
}

// Eksekusi deterministik sesuai payload — hanya DIREKTUR, hanya dari status disetujui.
export async function eksekusiTindakan(formData: FormData) {
  const user = await requireUser("tanya");
  const id = Number(formData.get("draftId"));
  const draft = await db.actionDraft.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!draft) redirect("/app/tanya?err=adr_tidak");
  if (!(ACTION_TRANSITIONS[draft.status] ?? []).includes("dieksekusi")) redirect("/app/tanya?err=adr_transisi");
  if (user.role !== "DIREKTUR") redirect("/app/tanya?err=adr_peran");

  const payload = JSON.parse(draft.payloadJson) as { jenis?: string; invoiceId?: number; policyId?: number };
  let note = "";
  await db.$transaction(async (tx) => {
    if (payload.jenis === "pengingat_invoice" && payload.invoiceId) {
      const inv = await tx.invoice.findFirst({ where: { id: payload.invoiceId, tenantId: user.tenantId } });
      if (inv) {
        await tx.notification.create({
          data: {
            tenantId: user.tenantId,
            title: `Pengingat invoice ${inv.number}`,
            body: `Invoice ${inv.number} (Rp ${inv.totalAmount.toLocaleString("id-ID")}) melewati jatuh tempo — tindak lanjut kolektibilitas.`,
            channel: "inapp", severity: "warning", refType: "Invoice", refId: String(inv.id),
          },
        });
        note = `pengingat invoice ${inv.number} dibuat`;
      }
    } else if (payload.jenis === "tugas_kepatuhan" && payload.policyId) {
      const pol = await tx.policyItem.findFirst({ where: { id: payload.policyId, tenantId: user.tenantId } });
      if (pol) {
        await tx.complianceItem.create({
          data: {
            tenantId: user.tenantId,
            title: `Review kebijakan ${pol.code} — ${pol.title}`,
            category: "legal",
            dueDate: new Date(Date.now() + 14 * 86400000),
            ownerRole: "KEPATUHAN",
          },
        });
        note = `tugas review kebijakan ${pol.code} dibuat (jatuh tempo 14 hari)`;
      }
    } else if (payload.jenis === "tugas_pembelian") {
      note = "usulan pembelian dicatat — buat PO di modul Pemasok";
    }
    await tx.actionDraft.update({
      where: { id: draft.id },
      data: { status: "dieksekusi", executedNote: note || "dieksekusi tanpa artefak" },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "ACTION_DRAFT_EXECUTED",
      subjectType: "ActionDraft", subjectId: String(draft.id),
      summary: `Usulan "${draft.title}" dieksekusi: ${note}`,
      meta: { ruleCode: draft.ruleCode },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "ActionDraft", aggregateId: String(draft.id),
      eventType: "ACTION_DRAFT_EXECUTED", payload: { ruleCode: draft.ruleCode, note },
    });
  });
  revalidatePath("/app/tanya");
  redirect("/app/tanya");
}
