"use server";

import { redirect } from "next/navigation";
import { createHash } from "crypto";
import fs from "fs/promises";
import path from "path";
import { db } from "@/lib/db";
import { setPortalSession, clearPortalSession, akhirHp, getPortalBooking, AGENT_COOKIE } from "@/lib/portal";
import { logAudit, emitOutbox } from "@/lib/audit";
import { VAULT_ROOT, VAULT_MAX_BYTES, VAULT_MIME_EXT, deteksiMime, containsEicarSignature } from "@/lib/vault";
import {
  buatKodeOtp, kedaluwarsaOtp, bolehKirimOtp, verifikasiKodeOtp, maskNomor, saltAcak,
} from "@/lib/otp";
import { enkripsiOtp } from "@/lib/kripto";

// ============================================================================
// Batch 6 (ADR-028) — OTP produksi portal jamaah & agen.
// Dua langkah: (1) kode booking/agen + 4 digit akhir HP → terbit OTP 6 digit
// (hash sha256 + AES untuk pengiriman, TTL 5 menit, maks 3 percobaan, rate limit
// 3 permintaan/10 menit); (2) verifikasi OTP → sesi portal.
// Tanpa adapter terkonfigurasi, OTP ditampilkan di layar dengan label DEMO
// (channel demo_screen) — produksi wajib adapter WA/SMS/email (ADR-030).
// ============================================================================

const OTP_JENDELA_MS = 10 * 60 * 1000;
const OTP_MAKS_KIRIM = 3;

async function terbitkanOtp(
  tenantId: number,
  purpose: "PORTAL" | "AGEN",
  subjectRef: string,
  phone: string,
  actorName: string,
  actorRole: "JAMAAH" | "AGEN",
  actionCode: string,
  redirectErr: string
) {
  // Rate limit pengiriman: maks 3 OTP per subjek per 10 menit.
  const recent = await db.portalOtp.count({
    where: { tenantId, purpose, subjectRef, createdAt: { gte: new Date(Date.now() - OTP_JENDELA_MS) } },
  });
  if (!bolehKirimOtp(recent)) redirect(`${redirectErr}=otp_rate`);

  const kode = buatKodeOtp();
  const salt = saltAcak();
  const { hashKode } = await import("@/lib/kripto");
  const otpHash = hashKode(salt, kode);
  const masked = maskNomor(phone);

  // channel demo_screen: tanpa adapter nyata — OTP tampil di layar berlabel DEMO.
  const otp = await db.portalOtp.create({
    data: {
      tenantId, purpose, subjectRef, maskedPhone: masked,
      channel: "demo_screen",
      salt, otpHash,
      otpEncrypted: enkripsiOtp(kode),
      expiresAt: kedaluwarsaOtp(new Date()),
      issuedByName: actorRole === "JAMAAH" ? "portal-jamaah" : "portal-agen",
    },
  });

  await db.$transaction(async (tx) => {
    await logAudit(tx, {
      tenantId,
      actorName,
      actorRole,
      actionCode,
      subjectType: "PortalOtp",
      subjectId: String(otp.id),
      summary: `Terbitkan OTP ${purpose} untuk ${subjectRef} ke ${masked} (TTL 5 menit, percobaan maks 3)`,
      meta: { otpId: otp.id, purpose, subjectRef, maskedPhone: masked, channel: "demo_screen" },
    });
    await emitOutbox(tx, {
      tenantId,
      aggregateType: "PortalOtp",
      aggregateId: String(otp.id),
      eventType: "PORTAL_OTP_ISSUED",
      payload: { purpose, subjectRef, maskedPhone: masked, channel: "demo_screen", otpId: otp.id },
    });
  });

  redirect(`/portal?otp=${otp.id}&ref=${encodeURIComponent(subjectRef)}&urusan=${purpose.toLowerCase()}`);
}

// Langkah 1 portal jamaah: validasi kode booking + 4 digit HP, terbitkan OTP.
export async function mintaOtpPortal(formData: FormData) {
  const kode = String(formData.get("kode") ?? "").trim().toUpperCase();
  const digit = String(formData.get("digit") ?? "").trim();
  if (!kode || !/^\d{4}$/.test(digit)) redirect("/portal?err=invalid");

  const booking = await db.booking.findFirst({
    where: { code: kode },
    include: { pilgrims: { include: { pilgrim: true } }, tenant: true },
  });
  if (!booking) redirect("/portal?err=invalid");

  const pemilik = booking.pilgrims.find((bp) => akhirHp(bp.pilgrim.phone) === digit);
  if (!pemilik) redirect("/portal?err=invalid");

  await terbitkanOtp(
    booking.tenantId, "PORTAL", booking.code, pemilik.pilgrim.phone ?? "",
    `Jamaah (${pemilik.pilgrim.fullName})`, "JAMAAH", "PORTAL_OTP_ISSUED", "/portal?err"
  );
}

// Langkah 2 portal jamaah: verifikasi OTP → sesi portal.
export async function verifikasiOtpPortal(formData: FormData) {
  const otpId = Number(formData.get("otpId"));
  const ref = String(formData.get("ref") ?? "").trim().toUpperCase();
  const kodeInput = String(formData.get("otpKode") ?? "").trim();
  if (!Number.isInteger(otpId) || !ref || !/^\d{6}$/.test(kodeInput)) redirect("/portal?err=otp_invalid");

  const otp = await db.portalOtp.findUnique({ where: { id: otpId } });
  if (!otp || otp.purpose !== "PORTAL" || otp.subjectRef !== ref) redirect("/portal?err=otp_invalid");

  const booking = await db.booking.findFirst({
    where: { code: otp.subjectRef },
    include: { pilgrims: { include: { pilgrim: true } } },
  });
  if (!booking) redirect("/portal?err=otp_invalid");

  const hasil = verifikasiKodeOtp(otp, kodeInput, new Date());
  if (!hasil.ok) {
    const attempts = hasil.alasan === "KODE_SALAH" ? otp.attempts + 1 : otp.attempts;
    if (otp.consumedAt === null && otp.attempts < attempts) {
      await db.portalOtp.update({ where: { id: otp.id }, data: { attempts } });
    }
    redirect(`/portal?otp=${otp.id}&ref=${encodeURIComponent(ref)}&urusan=portal&err=otp_${hasil.alasan === "KODE_SALAH" ? (attempts >= 3 ? "terkunci" : "salah") : hasil.alasan.toLowerCase()}`);
  }

  await db.portalOtp.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  await setPortalSession(booking.id);
  await logAudit(db, {
    tenantId: booking.tenantId,
    actorName: `Jamaah (${booking.pilgrims[0]?.pilgrim.fullName ?? booking.code})`,
    actorRole: "JAMAAH",
    actionCode: "PORTAL_LOGIN",
    subjectType: "Booking",
    subjectId: booking.code,
    summary: `Login portal jamaah ${booking.code} via OTP (verifikasi timing-safe berhasil)`,
    meta: { kode: booking.code, otpId: otp.id },
  });
  redirect("/portal/dashboard");
}

// Langkah 1 portal agen.
export async function mintaOtpAgen(formData: FormData) {
  const kode = String(formData.get("kode") ?? "").trim().toUpperCase();
  const digit = String(formData.get("digit") ?? "").trim();
  if (!kode || !/^\d{4}$/.test(digit)) redirect("/portal?err=agent_invalid");

  const agent = await db.agent.findFirst({ where: { code: kode, status: "aktif" }, include: { tenant: true } });
  if (!agent) redirect("/portal?err=agent_invalid");
  if (akhirHp(agent.phone) !== digit) redirect("/portal?err=agent_invalid");

  await terbitkanOtp(
    agent.tenantId, "AGEN", agent.code, agent.phone ?? "",
    `Agen (${agent.displayName})`, "AGEN", "AGENT_OTP_ISSUED", "/portal?err=agent"
  );
}

// Langkah 2 portal agen.
export async function verifikasiOtpAgen(formData: FormData) {
  const otpId = Number(formData.get("otpId"));
  const ref = String(formData.get("ref") ?? "").trim().toUpperCase();
  const kodeInput = String(formData.get("otpKode") ?? "").trim();
  if (!Number.isInteger(otpId) || !ref || !/^\d{6}$/.test(kodeInput)) redirect("/portal?err=otp_invalid");

  const otp = await db.portalOtp.findUnique({ where: { id: otpId } });
  if (!otp || otp.purpose !== "AGEN" || otp.subjectRef !== ref) redirect("/portal?err=otp_invalid");

  const agent = await db.agent.findFirst({ where: { code: otp.subjectRef, status: "aktif" }, include: { tenant: true } });
  if (!agent) redirect("/portal?err=otp_invalid");

  const hasil = verifikasiKodeOtp(otp, kodeInput, new Date());
  if (!hasil.ok) {
    const attempts = hasil.alasan === "KODE_SALAH" ? otp.attempts + 1 : otp.attempts;
    if (otp.consumedAt === null && otp.attempts < attempts) {
      await db.portalOtp.update({ where: { id: otp.id }, data: { attempts } });
    }
    redirect(`/portal?otp=${otp.id}&ref=${encodeURIComponent(ref)}&urusan=agen&err=otp_${hasil.alasan === "KODE_SALAH" ? (attempts >= 3 ? "terkunci" : "salah") : hasil.alasan.toLowerCase()}`);
  }

  await db.portalOtp.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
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
    summary: `Login portal agen ${agent.displayName} (${agent.code}) via OTP`,
    meta: { kode: agent.code, otpId: otp.id },
  });
  redirect("/portal/agen");
}

export async function portalLogout() {
  await clearPortalSession();
  redirect("/portal");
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
  const key = `${booking.tenantId}/portal/${booking.code}/${Date.now()}-${docType}${VAULT_MIME_EXT[mime] ?? ".bin"}`;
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
