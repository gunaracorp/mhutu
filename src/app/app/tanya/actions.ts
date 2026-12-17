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
