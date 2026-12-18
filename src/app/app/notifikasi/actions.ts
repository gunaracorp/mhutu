"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { pilihPenerima, AUDIENS_LABEL } from "@/lib/broadcast";
import { BROADCAST_TRANSITIONS } from "@/lib/state";


// ===== Notifikasi in-app (scaffold P19) =====
export async function tandaiDibaca(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));

  await db.notification.updateMany({
    where: {
      id,
      tenantId: user.tenantId,
      readAt: null,
      OR: [{ role: null }, { role: user.role }],
    },
    data: { readAt: new Date() },
  });

  revalidatePath("/app/notifikasi");
  revalidatePath("/app");
}

export async function tandaiSemuaDibaca() {
  const user = await requireUser();

  await db.notification.updateMany({
    where: {
      tenantId: user.tenantId,
      readAt: null,
      OR: [{ role: null }, { role: user.role }],
    },
    data: { readAt: new Date() },
  });

  revalidatePath("/app/notifikasi");
  revalidatePath("/app");
}

// ============================================================================
// Batch 5 — F019/F045: broadcast patuh-consent (kanal in-app siap; WA/email stub
// menyimpan intent tanpa mengirim — adapter resmi menyusul di Fase 20).
// ============================================================================
export async function buatBroadcast(formData: FormData) {
  const user = await requireUser("notifikasi");
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const channel = String(formData.get("channel") ?? "inapp");
  const audience = String(formData.get("audience") ?? "lead_aktif");
  const audienceRefId = Number(formData.get("audienceRefId") ?? 0) || null;
  const scheduledFor = String(formData.get("scheduledFor") ?? "");
  if (!title || !body) redirect("/app/notifikasi?err=bcast_isi");
  if (!["inapp", "wa_stub", "email_stub"].includes(channel)) redirect("/app/notifikasi?err=bcast_isi");
  if (!Object.keys(AUDIENS_LABEL).includes(audience)) redirect("/app/notifikasi?err=bcast_isi");

  await db.$transaction(async (tx) => {
    await tx.broadcastMessage.create({
      data: {
        tenantId: user.tenantId,
        title, body, channel, audience, audienceRefId,
        status: scheduledFor ? "terjadwal" : "draf",
        scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "BROADCAST_CREATED",
      subjectType: "BroadcastMessage", subjectId: title,
      summary: `Broadcast "${title}" (${channel} → ${audience}) ${scheduledFor ? "terjadwal " + scheduledFor : "sebagai draf"}`,
    });
  });
  revalidatePath("/app/notifikasi");
  redirect("/app/notifikasi");
}

// Kirim: audiens dihitung deterministik SAAT KIRIM — hanya consent pemasaran aktif,
// bukan suppressed, punya kontak. Terjadwal juga bisa dikirim manual (kick).
export async function kirimBroadcast(formData: FormData) {
  const user = await requireUser("notifikasi");
  const id = Number(formData.get("broadcastId"));
  const bc = await db.broadcastMessage.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!bc) redirect("/app/notifikasi?err=bcast_status");
  if (!(BROADCAST_TRANSITIONS[bc.status] ?? []).includes("terkirim")) redirect("/app/notifikasi?err=bcast_status");

  // Susun kandidat sesuai audiens
  type Kandidat = Parameters<typeof pilihPenerima>[0][number];
  const kandidat: Kandidat[] = [];

  if (bc.audience === "lead_aktif" || bc.audience === "alumni") {
    const leads = await db.lead.findMany({
      where: { tenantId: user.tenantId, status: bc.audience === "alumni" ? "konversi" : { not: "hilang" } },
    });
    const leadIds = leads.map((l) => l.id);
    const consents = await db.consent.findMany({
      where: { pilgrim: { tenantId: user.tenantId }, purposeCode: "pemasaran", status: "disetujui" },
      select: { pilgrimId: true },
    });
    void consents; // consent lead via tabel Consent milik pilgrim — lead non-konversi tanpa consent → suppressed
    for (const l of leads) {
      // Lead punya consent pemasaran hanya bila terkonversi dan pilgrim-nya menyetujui
      const cp = l.convertedPilgrimId;
      const ok = cp ? consents.some((c) => c.pilgrimId === cp) : false;
      kandidat.push({ jenis: "lead", name: l.name, contact: l.phone, consentPemasaran: ok, suppressed: l.status === "hilang" });
    }
  }

  if (bc.audience === "jamaah_keberangkatan") {
    if (!bc.audienceRefId) redirect("/app/notifikasi?err=bcast_isi");
    const dep = await db.departure.findFirst({
      where: { id: bc.audienceRefId, tenantId: user.tenantId },
      include: {
        bookings: {
          where: { status: { in: ["pending_payment", "confirmed", "completed"] } },
          include: { pilgrims: { include: { pilgrim: { include: { consents: true } } } } },
        },
      },
    });
    if (!dep) redirect("/app/notifikasi?err=bcast_status");
    for (const b of dep.bookings) {
      for (const bp of b.pilgrims) {
        const consent = bp.pilgrim.consents.some((c) => c.purposeCode === "pemasaran" && c.status === "disetujui");
        kandidat.push({
          jenis: "pilgrim",
          name: bp.pilgrim.fullName,
          contact: bp.pilgrim.phone,
          consentPemasaran: consent,
          suppressed: bp.pilgrim.recordStatus !== "aktif",
        });
      }
    }
  }

  const { penerima, suppressed } = pilihPenerima(kandidat);
  if (penerima.length === 0) redirect("/app/notifikasi?err=bcast_nihil");

  await db.$transaction(async (tx) => {
    if (bc.channel === "inapp") {
      // Kirim sebagai notifikasi in-app per peran umum (admin melihat hasil)
      await tx.notification.create({
        data: {
          tenantId: user.tenantId,
          title: `Broadcast: ${bc.title}`,
          body: `${bc.body} (diterima ${penerima.length} penerima via broadcast patuh-consent)`,
          channel: "inapp",
          severity: "info",
        },
      });
    }
    // wa_stub / email_stub: TIDAK mengirim — hanya intent (adapter resmi Fase 20)
    await tx.broadcastMessage.update({
      where: { id: bc.id },
      data: { status: "terkirim", sentAt: new Date(), recipientCount: penerima.length, suppressedCount: suppressed, sentBy: user.name },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "BROADCAST_SENT",
      subjectType: "BroadcastMessage", subjectId: String(bc.id),
      summary: `Broadcast "${bc.title}" terkirim via ${bc.channel}: ${penerima.length} penerima, ${suppressed} ditahan (consent/suppression)`,
      meta: { channel: bc.channel, penerima: penerima.length, suppressed },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "BroadcastMessage", aggregateId: String(bc.id),
      eventType: "BROADCAST_SENT", payload: { channel: bc.channel, recipients: penerima.length, suppressed },
    });
  });
  revalidatePath("/app/notifikasi");
  redirect("/app/notifikasi");
}

export async function batalkanBroadcast(formData: FormData) {
  const user = await requireUser("notifikasi");
  const id = Number(formData.get("broadcastId"));
  const bc = await db.broadcastMessage.findFirst({ where: { id, tenantId: user.tenantId } });
  if (!bc) redirect("/app/notifikasi?err=bcast_status");
  if (!(BROADCAST_TRANSITIONS[bc.status] ?? []).includes("dibatalkan")) redirect("/app/notifikasi?err=bcast_status");

  await db.$transaction(async (tx) => {
    await tx.broadcastMessage.update({ where: { id: bc.id }, data: { status: "dibatalkan" } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "BROADCAST_CANCELLED",
      subjectType: "BroadcastMessage", subjectId: String(bc.id),
      summary: `Broadcast "${bc.title}" dibatalkan sebelum kirim`,
    });
  });
  revalidatePath("/app/notifikasi");
  redirect("/app/notifikasi");
}
