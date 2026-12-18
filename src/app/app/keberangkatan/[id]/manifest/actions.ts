"use server";

// Aksi modul Manifest — F025 (manifest berversi + konflik) + F026 (bagasi QR chain-of-custody).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import {
  barisManifest, deteksiKonflik, checksumManifest,
  BAG_TRANSITIONS_LIB, SCAN_KIND_FOR_STATUS,
} from "@/lib/manifest";

function pathOf(id: number) { return `/app/keberangkatan/${id}/manifest`; }

// F025 — generate versi manifest baru: supersede versi lama, simpan snapshot + konflik + checksum.
export async function generateManifest(formData: FormData) {
  const user = await requireUser("keberangkatan");
  const departureId = Number(formData.get("departureId"));
  if (!Number.isInteger(departureId)) redirect("/app/keberangkatan?err=isi");

  const dep = await db.departure.findFirst({
    where: { id: departureId, tenantId: user.tenantId },
    include: {
      bookings: {
        where: { status: { in: ["pending_payment", "confirmed", "completed"] } },
        include: { pilgrims: { include: { pilgrim: { include: { documents: true } } } } },
      },
    },
  });
  if (!dep) redirect("/app/keberangkatan?err=tidak_ditemukan");

  const rows = barisManifest(dep.bookings);
  if (rows.length === 0) redirect(pathOf(dep.id) + "?err=kosong");
  const konflik = deteksiKonflik(rows, { returnDate: dep.returnDate });
  const checksum = checksumManifest(rows, 0); // checksum pada payload, bukan nomor versi

  await db.$transaction(async (tx) => {
    // supersede versi aktif lama
    await tx.manifestVersion.updateMany({
      where: { departureId: dep.id, status: "aktif" },
      data: { status: "superseded" },
    });
    const last = await tx.manifestVersion.findFirst({
      where: { departureId: dep.id },
      orderBy: { version: "desc" },
    });
    const version = (last?.version ?? 0) + 1;
    await tx.manifestVersion.create({
      data: {
        departureId: dep.id,
        version,
        status: "aktif",
        pilgrimCount: rows.length,
        payloadJson: JSON.stringify(rows),
        conflictsJson: JSON.stringify(konflik),
        checksum, // checksum payload-kanonik (tanpa versi) agar baris sama => checksum sama
        generatedBy: user.name,
        generatedRole: user.role,
      },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "MANIFEST_GENERATED",
      subjectType: "Departure", subjectId: dep.code,
      summary: `Manifest v${version}: ${rows.length} jamaah, ${konflik.length} konflik, checksum ${checksum.slice(0, 12)}…`,
      meta: { version, pilgrimCount: rows.length, conflictCount: konflik.length, checksum },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "ManifestVersion", aggregateId: `${dep.code}#v${version}`,
      eventType: "MANIFEST_GENERATED", payload: { version, pilgrimCount: rows.length, checksum },
    });
  });
  revalidatePath(pathOf(dep.id));
  redirect(pathOf(dep.id));
}

// F026 — cetak tag bagasi untuk seluruh jamaah manifest aktif yang belum bertag.
export async function cetakBagasi(formData: FormData) {
  const user = await requireUser("keberangkatan");
  const departureId = Number(formData.get("departureId"));
  const dep = await db.departure.findFirst({
    where: { id: departureId, tenantId: user.tenantId },
    include: {
      bookings: {
        where: { status: { in: ["pending_payment", "confirmed", "completed"] } },
        include: { pilgrims: { where: { status: "ikut" }, include: { pilgrim: true } } },
      },
    },
  });
  if (!dep) redirect("/app/keberangkatan?err=tidak_ditemukan");

  const existingTags = await db.bagTag.findMany({
    where: { departureId: dep.id, tenantId: user.tenantId },
    select: { pilgrimId: true },
  });
  const sudah = new Set(existingTags.map((t) => t.pilgrimId));
  const kandidat = dep.bookings.flatMap((b) => b.pilgrims).filter((bp) => !sudah.has(bp.pilgrimId));
  if (kandidat.length === 0) redirect(pathOf(dep.id) + "?err=bagasi_ada");

  const totalSudah = existingTags.length;
  await db.$transaction(async (tx) => {
    let n = totalSudah;
    for (const bp of kandidat) {
      n += 1;
      const code = `BAG-${dep.code}-${String(n).padStart(2, "0")}`;
      const publicId = `B${dep.id}P${bp.pilgrimId}`;
      await tx.bagTag.create({
        data: {
          tenantId: user.tenantId,
          departureId: dep.id,
          pilgrimId: bp.pilgrimId,
          code,
          qrPayload: `mhutu-bag-v1|${code}|${publicId}`,
        },
      });
    }
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "BAGTAG_PRINTED",
      subjectType: "Departure", subjectId: dep.code,
      summary: `${kandidat.length} tag bagasi dicetak untuk ${dep.code}`,
      meta: { printed: kandidat.length },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "BagTag", aggregateId: dep.code,
      eventType: "BAGTAG_PRINTED", payload: { printed: kandidat.length },
    });
  });
  revalidatePath(pathOf(dep.id));
  redirect(pathOf(dep.id));
}

// F026 — pindai tag: transisi kustodi dijaga state machine append-only.
export async function pindaiBagasi(formData: FormData) {
  const user = await requireUser("keberangkatan");
  const tagId = Number(formData.get("tagId"));
  const target = String(formData.get("target") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!Number.isInteger(tagId)) redirect("/app/keberangkatan?err=isi");

  const tag = await db.bagTag.findFirst({
    where: { id: tagId, tenantId: user.tenantId },
    include: { departure: true },
  });
  if (!tag) redirect("/app/keberangkatan?err=tidak_ditemukan");

  const allowed = BAG_TRANSITIONS_LIB[tag.status] ?? [];
  if (!allowed.includes(target)) redirect(pathOf(tag.departureId) + "?err=kustodi");

  await db.$transaction(async (tx) => {
    await tx.bagScan.create({
      data: { tagId: tag.id, kind: SCAN_KIND_FOR_STATUS[target] ?? "SCAN", actorName: user.name, note },
    });
    await tx.bagTag.update({ where: { id: tag.id }, data: { status: target } });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "BAGTAG_SCAN",
      subjectType: "BagTag", subjectId: tag.code,
      summary: `${tag.code}: ${tag.status} → ${target}${note ? ` (${note})` : ""}`,
    });
  });
  revalidatePath(pathOf(tag.departureId));
  redirect(pathOf(tag.departureId));
}
