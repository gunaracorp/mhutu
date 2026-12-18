"use server";

import { redirect } from "next/navigation";
import { createHash } from "crypto";
import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";
import { setPortalSession, clearPortalSession, akhirHp, getPortalBooking, AGENT_COOKIE } from "@/lib/portal";
import { logAudit, emitOutbox } from "@/lib/audit";
import { VAULT_ROOT, VAULT_MAX_BYTES, VAULT_MIME_EXT, deteksiMime, containsEicarSignature } from "@/lib/vault";

// Login portal jamaah (demo): kode booking + 4 digit akhir HP jamaah mana pun di booking.
export async function portalLogin(formData: FormData) {
  const kode = String(formData.get("kode") ?? "").trim().toUpperCase();
  const digit = String(formData.get("digit") ?? "").trim();

  if (!kode || !/^\d{4}$/.test(digit)) redirect("/portal?err=invalid");

  const booking = await db.booking.findFirst({
    where: { code: kode },
    include: { pilgrims: { include: { pilgrim: true } }, tenant: true },
  });
  if (!booking) redirect("/portal?err=invalid");

  const cocok = booking.pilgrims.some((bp) => akhirHp(bp.pilgrim.phone) === digit);
  if (!cocok) redirect("/portal?err=invalid");

  await setPortalSession(booking.id);
  await logAudit(db, {
    tenantId: booking.tenantId,
    actorName: `Jamaah (${booking.pilgrims[0]?.pilgrim.fullName ?? booking.code})`,
    actorRole: "JAMAAH",
    actionCode: "PORTAL_LOGIN",
    subjectType: "Booking",
    subjectId: booking.code,
    summary: `Login portal jamaah untuk booking ${booking.code} (verifikasi 4 digit HP berhasil)`,
    meta: { kode: booking.code },
  });

  redirect("/portal/dashboard");
}

export async function portalLogout() {
  await clearPortalSession();
  redirect("/portal");
}

// ============================================================================
// Batch 5 — F031 Portal Agen + F042 upload dokumen jamaah self-service
// ============================================================================

// F031 — Login agen: kode agen + 4 digit akhir HP agen (pola sama dengan portal jamaah).
// Produksi: OTP + rate limit + hash (ADR-013).
export async function agentLogin(formData: FormData) {
  const kode = String(formData.get("kode") ?? "").trim().toUpperCase();
  const digit = String(formData.get("digit") ?? "").trim();
  if (!kode || !/^\d{4}$/.test(digit)) redirect("/portal?err=agent_invalid");

  const agent = await db.agent.findFirst({
    where: { code: kode, status: "aktif" },
    include: { tenant: true },
  });
  if (!agent) redirect("/portal?err=agent_invalid");
  if (akhirHp(agent.phone) !== digit) redirect("/portal?err=agent_invalid");

  const store = await (await import("next/headers")).cookies();
  store.set(AGENT_COOKIE, String(agent.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/portal",
    maxAge: 60 * 60 * 8,
  });
  await logAudit(db, {
    tenantId: agent.tenantId,
    actorName: `Agen (${agent.displayName})`,
    actorRole: "AGEN",
    actionCode: "AGENT_PORTAL_LOGIN",
    subjectType: "Agent",
    subjectId: agent.code,
    summary: `Login portal agen ${agent.displayName} (${agent.code})`,
    meta: { kode: agent.code },
  });
  redirect("/portal/agen");
}

export async function agentLogout() {
  const store = await (await import("next/headers")).cookies();
  store.delete(AGENT_COOKIE);
  redirect("/portal");
}

// F042 — Upload dokumen oleh jamaah via portal → brankas privat (magic bytes + sha256 + EICAR scan).
export async function portalUpload(formData: FormData) {
  const booking = await getPortalBooking();
  if (!booking) redirect("/portal");

  const file = formData.get("file");
  const docType = String(formData.get("docType") ?? "paspor");
  if (!(file instanceof File) || file.size === 0) redirect("/portal/dashboard?err=upload_isi");
  if (file.size > VAULT_MAX_BYTES) redirect("/portal/dashboard?err=upload_besar");

  const buf = Buffer.from(await file.arrayBuffer());
  const mime = deteksiMime(buf);
  if (!mime) redirect("/portal/dashboard?err=upload_tipe");
  if (containsEicarSignature(buf)) redirect("/portal/dashboard?err=upload_virus");

  const sha256 = createHash("sha256").update(buf).digest("hex");
  const key = `${booking.tenantId}/portal/${booking.code}/${Date.now()}-${docType}${VAULT_MIME_EXT[mime]}`;
  const abs = path.join(VAULT_ROOT, key);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, buf);

  // Tautkan ke jamaah pertama pada booking (pemilik dokumen) — bisa dipilih di produksi
  const bp = booking.pilgrims[0];
  if (!bp) redirect("/portal/dashboard?err=upload_isi");

  await db.$transaction(async (tx) => {
    const vf = await tx.vaultFile.create({
      data: {
        tenantId: booking.tenantId,
        pilgrimId: bp.pilgrimId,
        docType,
        title: `${docType} — ${bp.pilgrim.fullName} (portal)`,
        fileName: file.name.slice(0, 120),
        mimeType: mime,
        sizeBytes: buf.length,
        sha256,
        storageKey: key,
        status: "tersimpan",
        scanNote: "portal upload — magic bytes + EICAR scan OK",
        uploadedBy: `Jamaah (${bp.pilgrim.fullName})`,
      },
    });
    await logAudit(tx, {
      tenantId: booking.tenantId,
      actorName: `Jamaah (${bp.pilgrim.fullName})`,
      actorRole: "JAMAAH",
      actionCode: "PORTAL_UPLOAD",
      subjectType: "VaultFile",
      subjectId: String(vf.id),
      summary: `Upload via portal: ${docType} (${buf.length} byte, sha256 ${sha256.slice(0, 12)}…) untuk booking ${booking.code}`,
      meta: { docType, sha256, sizeBytes: buf.length },
    });
    await emitOutbox(tx, {
      tenantId: booking.tenantId,
      aggregateType: "VaultFile",
      aggregateId: String(vf.id),
      eventType: "PORTAL_UPLOAD",
      payload: { docType, bookingCode: booking.code, sha256 },
    });
  });
  redirect("/portal/dashboard?ok=upload");
}
