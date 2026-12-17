"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createHash, randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { VAULT_ROOT, VAULT_MAX_BYTES, VAULT_MIME_EXT, deteksiMime, containsEicarSignature } from "@/lib/vault";

// ===== Unggah berkas ke penyimpanan privat (+ scan stub) =====
export async function unggahDokumen(formData: FormData) {
  const user = await requireUser("vault");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) redirect("/app/vault?err=file");
  if (file.size > VAULT_MAX_BYTES) redirect("/app/vault?err=ukuran");

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = deteksiMime(buf);
  if (!mime) redirect("/app/vault?err=tipe");

  const docType = String(formData.get("docType") ?? "kontrak");
  const title = String(formData.get("title") ?? "").trim() || file.name;
  const pilgrimIdRaw = Number(formData.get("pilgrimId"));
  const pilgrimId = pilgrimIdRaw > 0 ? pilgrimIdRaw : null;
  if (pilgrimId) {
    const p = await db.pilgrim.findFirst({ where: { id: pilgrimId, tenantId: user.tenantId } });
    if (!p) redirect("/app/vault?err=jamaah");
  }

  const diblokirScan = containsEicarSignature(buf);
  const sha256 = createHash("sha256").update(buf).digest("hex");

  await db.$transaction(async (tx) => {
    let storageKey = "";
    if (!diblokirScan) {
      storageKey = `${user.tenantId}/${randomUUID()}${VAULT_MIME_EXT[mime]}`;
      const abs = path.join(VAULT_ROOT, storageKey);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, buf);
    }
    const vf = await tx.vaultFile.create({
      data: {
        tenantId: user.tenantId,
        pilgrimId,
        docType,
        title,
        fileName: file.name,
        mimeType: mime,
        sizeBytes: buf.length,
        sha256,
        storageKey,
        status: diblokirScan ? "diblokir" : "tersimpan",
        scanNote: diblokirScan
          ? "Malware scan (stub demo): pola EICAR terdeteksi — berkas TIDAK disimpan ke penyimpanan."
          : "Malware scan (stub demo): magic bytes valid, tidak ada pola berbahaya.",
        uploadedBy: user.name,
        uploadedById: user.id,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: diblokirScan ? "VAULT_UPLOAD_BLOCKED" : "VAULT_UPLOADED",
      subjectType: "VaultFile",
      subjectId: vf.id,
      summary: diblokirScan
        ? `Unggahan "${title}" DIBLOKIR oleh scan stub (pola EICAR)`
        : `Berkas "${title}" diunggah ke brankas (${(buf.length / 1024).toFixed(1)} KB, sha256 ${sha256.slice(0, 8)}…)`,
      meta: { docType, mime, size: buf.length, pilgrimId, blocked: diblokirScan },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "VaultFile",
      aggregateId: String(vf.id),
      eventType: diblokirScan ? "VaultUploadBlocked" : "VaultFileUploaded",
      payload: { id: vf.id, title, docType, blocked: diblokirScan },
    });
  });

  revalidatePath("/app/vault");
  redirect(diblokirScan ? "/app/vault?ok=diblokir" : "/app/vault?ok=1");
}

// ===== Blokir / pulihkan berkas (kontrol kepatuhan) =====
export async function ubahStatusVault(formData: FormData) {
  const user = await requireUser("vault");
  const id = Number(formData.get("id"));
  const next = String(formData.get("next") ?? "");
  if (!["diblokir", "tersimpan"].includes(next)) redirect("/app/vault?err=transisi");

  const vf = await db.vaultFile.findUnique({ where: { id } });
  if (!vf || vf.tenantId !== user.tenantId) redirect("/app/vault?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    await tx.vaultFile.update({
      where: { id },
      data: {
        status: next,
        scanNote: next === "diblokir"
          ? `Diblokir manual oleh ${user.name} — akses unduh dimatikan.`
          : `Dipulihkan manual oleh ${user.name}.`,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name,
      actorRole: user.role,
      actionCode: "VAULT_STATUS_CHANGED",
      subjectType: "VaultFile",
      subjectId: id,
      summary: `Berkas "${vf.title}" ${next === "diblokir" ? "diblokir" : "dipulihkan"} oleh ${user.name}`,
      meta: { from: vf.status, to: next },
    });
  });

  revalidatePath("/app/vault");
}
