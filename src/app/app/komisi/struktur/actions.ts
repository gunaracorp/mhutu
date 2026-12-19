"use server";

// Aksi struktur komisi (Batch 7, ADR-032) — anti-siklus divalidasi di lib.
// Batch 8 (ADR-034): usulan + keputusan perubahan struktur (approval workflow).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { aturStruktur, nonaktifkanStruktur, StrukturException } from "@/lib/komisi";
import { usulkanPerubahanStruktur, setujuiPerubahanStruktur, tolakPerubahanStruktur, UsulanException } from "@/lib/struktur-approval";

function kembali(kueri: string) {
  return `/app/komisi/struktur${kueri ? `?${kueri}` : ""}`;
}

export async function aksiAturStruktur(formData: FormData) {
  const user = await requireUser("struktur");
  const agentId = Number(formData.get("agentId"));
  const uplineAgentId = Number(formData.get("uplineAgentId"));
  const level = Number(formData.get("level"));
  const bps = Number(formData.get("bps"));
  const note = String(formData.get("note") ?? "");
  if (!Number.isInteger(agentId) || !Number.isInteger(uplineAgentId) || !Number.isInteger(level) || !Number.isInteger(bps)) {
    redirect(kembali("err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await aturStruktur(tx, {
        tenantId: user.tenantId, agentId, uplineAgentId, level, bps, note,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof StrukturException) redirect(kembali(`err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/komisi/struktur");
  redirect(kembali("ok=simpan"));
}

export async function aksiNonaktifkanStruktur(formData: FormData) {
  const user = await requireUser("struktur");
  const structureId = Number(formData.get("structureId"));
  if (!Number.isInteger(structureId)) redirect(kembali("err=isi"));
  try {
    await db.$transaction(async (tx) => {
      await nonaktifkanStruktur(tx, { tenantId: user.tenantId, structureId, actorName: user.name, actorRole: user.role });
    });
  } catch (e) {
    if (e instanceof StrukturException) redirect(kembali(`err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/komisi/struktur");
  redirect(kembali("ok=nonaktif"));
}

// ===== Batch 8 (ADR-034) — usulan + keputusan perubahan struktur =====

export async function aksiUsulkanStruktur(formData: FormData) {
  const user = await requireUser("struktur");
  const agentId = Number(formData.get("agentId"));
  const uplineAgentId = Number(formData.get("uplineAgentId"));
  const level = Number(formData.get("level"));
  const bps = Number(formData.get("bps"));
  const note = String(formData.get("note") ?? "");
  if (!Number.isInteger(agentId) || !Number.isInteger(uplineAgentId) || !Number.isInteger(level) || !Number.isInteger(bps)) {
    redirect(kembali("err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await usulkanPerubahanStruktur(tx, {
        tenantId: user.tenantId, agentId, uplineAgentId, level, bps, note,
        requestedByUserId: user.id, requestedByName: user.name, requestedByRole: user.role,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof UsulanException) redirect(kembali(`err=${e.kode}`));
    if (e instanceof StrukturException) redirect(kembali(`err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/komisi/struktur");
  redirect(kembali("ok=usulan"));
}

export async function aksiSetujuiStruktur(formData: FormData) {
  const user = await requireUser("struktur");
  const requestId = Number(formData.get("requestId"));
  const decideNote = String(formData.get("decideNote") ?? "");
  if (!Number.isInteger(requestId)) redirect(kembali("err=isi"));
  try {
    await db.$transaction(async (tx) => {
      await setujuiPerubahanStruktur(tx, {
        tenantId: user.tenantId, requestId,
        decidedByUserId: user.id, decidedByName: user.name, decidedByRole: user.role,
        decideNote,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof UsulanException) redirect(kembali(`err=${e.kode}`));
    if (e instanceof StrukturException) redirect(kembali(`err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/komisi/struktur");
  redirect(kembali("ok=setujui"));
}

export async function aksiTolakStruktur(formData: FormData) {
  const user = await requireUser("struktur");
  const requestId = Number(formData.get("requestId"));
  const decideNote = String(formData.get("decideNote") ?? "");
  if (!Number.isInteger(requestId)) redirect(kembali("err=isi"));
  try {
    await db.$transaction(async (tx) => {
      await tolakPerubahanStruktur(tx, {
        tenantId: user.tenantId, requestId,
        decidedByUserId: user.id, decidedByName: user.name, decidedByRole: user.role,
        decideNote,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof UsulanException) redirect(kembali(`err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/komisi/struktur");
  redirect(kembali("ok=tolak"));
}
