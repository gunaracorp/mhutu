"use server";

// Aksi Rooming & Bus (Batch 7, ADR-031) — kapasitas HARD LIMIT divalidasi di lib.
// Batch 8 (ADR-035): auto-assign kamar per gender + duplikasi rooming.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { tambahRoom, tambahBus, hapusRoom, hapusBus, autoAssignKamar, duplikasiRooming, RoomingException, type HasilAutoAssign } from "@/lib/rooming";

function kembali(depId: number, kueri: string) {
  return `/app/rooming?departure=${depId}${kueri ? `&${kueri}` : ""}`;
}

export async function aksiTambahRoom(formData: FormData) {
  const user = await requireUser("rooming");
  const departureId = Number(formData.get("departureId"));
  const bookingPilgrimId = Number(formData.get("bookingPilgrimId"));
  const roomNo = String(formData.get("roomNo") ?? "");
  const roomType = String(formData.get("roomType") ?? "");
  const hotelName = String(formData.get("hotelName") ?? "");
  if (!Number.isInteger(departureId) || !Number.isInteger(bookingPilgrimId)) {
    redirect(kembali(departureId || 0, "err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await tambahRoom(tx, {
        tenantId: user.tenantId, departureId, bookingPilgrimId,
        roomNo, roomType, hotelName,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(departureId, `err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/rooming");
  redirect(kembali(departureId, "ok=kamar"));
}

export async function aksiTambahBus(formData: FormData) {
  const user = await requireUser("rooming");
  const departureId = Number(formData.get("departureId"));
  const bookingPilgrimId = Number(formData.get("bookingPilgrimId"));
  const busNo = String(formData.get("busNo") ?? "");
  const seatNo = Number(formData.get("seatNo"));
  const plateNo = String(formData.get("plateNo") ?? "");
  const driverName = String(formData.get("driverName") ?? "");
  const capacityRaw = Number(formData.get("capacity"));
  const capacity = Number.isInteger(capacityRaw) && capacityRaw > 0 ? capacityRaw : undefined;
  if (!Number.isInteger(departureId) || !Number.isInteger(bookingPilgrimId)) {
    redirect(kembali(departureId || 0, "err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await tambahBus(tx, {
        tenantId: user.tenantId, departureId, bookingPilgrimId,
        busNo, seatNo, plateNo, driverName, capacity,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(departureId, `err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/rooming");
  redirect(kembali(departureId, "ok=bus"));
}

export async function aksiHapusRoom(formData: FormData) {
  const user = await requireUser("rooming");
  const departureId = Number(formData.get("departureId"));
  const bookingPilgrimId = Number(formData.get("bookingPilgrimId"));
  if (!Number.isInteger(departureId) || !Number.isInteger(bookingPilgrimId)) {
    redirect(kembali(departureId || 0, "err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await hapusRoom(tx, { tenantId: user.tenantId, departureId, bookingPilgrimId, actorName: user.name, actorRole: user.role });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(departureId, `err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/rooming");
  redirect(kembali(departureId, "ok=hapus"));
}

export async function aksiHapusBus(formData: FormData) {
  const user = await requireUser("rooming");
  const departureId = Number(formData.get("departureId"));
  const bookingPilgrimId = Number(formData.get("bookingPilgrimId"));
  if (!Number.isInteger(departureId) || !Number.isInteger(bookingPilgrimId)) {
    redirect(kembali(departureId || 0, "err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await hapusBus(tx, { tenantId: user.tenantId, departureId, bookingPilgrimId, actorName: user.name, actorRole: user.role });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(departureId, `err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/rooming");
  redirect(kembali(departureId, "ok=hapus"));
}

// ===== Batch 8 (ADR-035) — auto-assign kamar per gender & duplikasi rooming =====

export async function aksiAutoAssign(formData: FormData) {
  const user = await requireUser("rooming");
  const departureId = Number(formData.get("departureId"));
  const roomType = String(formData.get("roomType") ?? "quad");
  const prefix = String(formData.get("prefix") ?? "K-");
  const hotelName = String(formData.get("hotelName") ?? "");
  if (!Number.isInteger(departureId)) redirect(kembali(departureId || 0, "err=isi"));
  let hasil: HasilAutoAssign | null = null;
  try {
    await db.$transaction(async (tx) => {
      hasil = await autoAssignKamar(tx, {
        tenantId: user.tenantId, departureId, roomType, prefix, hotelName,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(departureId, `err=${e.kode}`));
    throw e;
  }
  const h = hasil as HasilAutoAssign | null;
  revalidatePath("/app/rooming");
  redirect(
    kembali(
      departureId,
      `ok=auto&tempatkan=${h?.ditempatkan ?? 0}&lewati=${h?.dilewati.length ?? 0}&baru=${h?.kamarBaru.length ?? 0}`
    )
  );
}

export async function aksiDuplikasi(formData: FormData) {
  const user = await requireUser("rooming");
  const toDepartureId = Number(formData.get("toDepartureId"));
  const fromDepartureId = Number(formData.get("fromDepartureId"));
  const sertakanBus = String(formData.get("sertakanBus") ?? "") === "1";
  if (!Number.isInteger(toDepartureId) || !Number.isInteger(fromDepartureId)) {
    redirect(kembali(toDepartureId || 0, "err=isi"));
  }
  try {
    await db.$transaction(async (tx) => {
      await duplikasiRooming(tx, {
        tenantId: user.tenantId, fromDepartureId, toDepartureId, sertakanBus,
        actorName: user.name, actorRole: user.role,
      });
    });
  } catch (e) {
    if (e instanceof RoomingException) redirect(kembali(toDepartureId, `err=${e.kode}`));
    throw e;
  }
  revalidatePath("/app/rooming");
  redirect(kembali(toDepartureId, "ok=duplikasi"));
}
