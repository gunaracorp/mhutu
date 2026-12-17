"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { postJournal } from "@/lib/journal";
import { logAudit, emitOutbox } from "@/lib/audit";

function parseUang(raw: FormDataEntryValue | null): number {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits ? Math.min(Number(digits), 500_000_000_000) : 0;
}

// ===== Jurnal manual (wajib berimbang — ditolak di server bila tidak) =====
export async function simpanJurnal(formData: FormData) {
  const user = await requireUser("laporan");

  const memo = String(formData.get("memo") ?? "").trim();
  const entryDateRaw = String(formData.get("entryDate") ?? "");
  const entryDate = entryDateRaw ? new Date(entryDateRaw) : new Date();

  const lines: { accountCode: string; debit: number; credit: number }[] = [];
  for (let i = 1; i <= 4; i++) {
    const accountCode = String(formData.get(`akun${i}`) ?? "");
    if (!accountCode) continue;
    const debit = parseUang(formData.get(`debit${i}`));
    const credit = parseUang(formData.get(`credit${i}`));
    if (debit > 0 && credit > 0) redirect("/app/laporan?err=dua_sisi");
    if (debit > 0 || credit > 0) lines.push({ accountCode, debit, credit });
  }

  if (!memo) redirect("/app/laporan?err=memo");
  if (lines.length < 2) redirect("/app/laporan?err=minimal");
  const totD = lines.reduce((s, l) => s + l.debit, 0);
  const totC = lines.reduce((s, l) => s + l.credit, 0);
  if (totD !== totC) redirect("/app/laporan?err=imbang");
  if (totD <= 0) redirect("/app/laporan?err=nol");

  await db.$transaction(async (tx) => {
    const number = await postJournal(tx, {
      tenantId: user.tenantId,
      memo,
      source: "MANUAL",
      entryDate,
      lines,
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "JOURNAL_POSTED",
      subjectType: "JournalEntry",
      subjectId: number,
      summary: `Jurnal manual ${number} diposting (Rp ${totD.toLocaleString("id-ID")}) — ${memo}`,
      meta: { lines },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "JournalEntry",
      aggregateId: number,
      eventType: "JournalPosted",
      payload: { number, total: totD },
    });
  });

  revalidatePath("/app/laporan");
  revalidatePath("/app/keuangan");
  redirect("/app/laporan?ok=1");
}
