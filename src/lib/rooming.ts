// MHUTU — Engine rooming & penugasan bus (Batch 7, ADR-031)
// Penempatan jamaah ke kamar hotel & bus per keberangkatan.
// Aturan (semua divalidasi server, bukan hanya UI):
//   1. Kapasitas HARD LIMIT — kamar double=2 / triple=3 / quad=4; bus bawaan 44 kursi.
//      (MySQL baseline juga membawa CHECK seat_no <= capacity.)
//   2. Satu jamaah = tepat satu kamar & satu bus per keberangkatan — penugasan ulang
//      berarti PEMINDAHAN (update), bukan duplikat (@@unique per bookingPilgrim).
//   3. Pindah kamar/bus memvalidasi kapasitas tujuan TANPA menghitung dirinya sendiri.
//   4. Hanya jamaah berstatus "ikut" pada keberangkatan tersebut yang dapat ditugaskan.
//   5. Semua mutasi ter-audit (ROOM_ASSIGNED / ROOM_REMOVED / BUS_ASSIGNED / BUS_REMOVED).
import type { Db } from "./journal";
import { logAudit } from "./audit";

export const KAPASITAS_KAMAR: Record<string, number> = { double: 2, triple: 3, quad: 4 };
export const KAPASITAS_BUS_BAWAAN = 44;

export type RoomingError = { kode: string; pesan: string };
export class RoomingException extends Error {
  kode: string;
  constructor(kode: string, pesan: string) {
    super(pesan);
    this.kode = kode;
  }
}

type Actor = { actorName: string; actorRole: string };

async function muatBookingPilgrim(
  db: Db,
  tenantId: number,
  departureId: number,
  bookingPilgrimId: number
) {
  const bp = await db.bookingPilgrim.findFirst({
    where: { id: bookingPilgrimId, booking: { tenantId, departureId } },
    include: { pilgrim: { select: { fullName: true } }, booking: { select: { code: true } } },
  });
  if (!bp) {
    throw new RoomingException("tidak_ditemukan", "Jamaah tidak ditemukan pada keberangkatan ini.");
  }
  if (bp.status !== "ikut") {
    throw new RoomingException("batal", "Jamaah berstatus batal — tidak dapat ditugaskan.");
  }
  return bp;
}

// Penempatan kamar. roomType menentukan kapasitas; bila jamaah sudah punya kamar
// lain pada keberangkatan yang sama → dipindahkan (update) setelah kapasitas dicek.
export async function tambahRoom(
  db: Db,
  ctx: Actor & { tenantId: number; departureId: number; bookingPilgrimId: number; roomNo: string; roomType: string; hotelName?: string | null }
): Promise<{ moved: boolean }> {
  const roomNo = ctx.roomNo.trim();
  const roomType = ctx.roomType.trim();
  if (!roomNo || !KAPASITAS_KAMAR[roomType]) {
    throw new RoomingException("isi", "Nomor kamar & jenis kamar wajib diisi (double/triple/quad).");
  }
  const bp = await muatBookingPilgrim(db, ctx.tenantId, ctx.departureId, ctx.bookingPilgrimId);

  const lama = await db.roomAssignment.findUnique({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
  });
  if (lama && lama.roomNo === roomNo && lama.roomType === roomType) return { moved: false };

  const penghuni = await db.roomAssignment.count({
    where: { tenantId: ctx.tenantId, departureId: ctx.departureId, roomNo, bookingPilgrimId: { not: bp.id } },
  });
  if (penghuni >= KAPASITAS_KAMAR[roomType]) {
    throw new RoomingException(
      "kamar_penuh",
      `Kamar ${roomNo} (${roomType}) sudah berisi ${penghuni} dari maksimum ${KAPASITAS_KAMAR[roomType]}.`
    );
  }

  await db.roomAssignment.upsert({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
    create: {
      tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id,
      roomNo, roomType, hotelName: ctx.hotelName?.trim() || null,
      assignedByName: ctx.actorName, assignedRole: ctx.actorRole,
    },
    update: { roomNo, roomType, hotelName: ctx.hotelName?.trim() || null, assignedByName: ctx.actorName, assignedRole: ctx.actorRole },
  });

  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: lama ? "ROOM_MOVED" : "ROOM_ASSIGNED",
    subjectType: "RoomAssignment", subjectId: roomNo,
    summary: lama
      ? `${bp.pilgrim.fullName} (${bp.booking.code}) pindah kamar ${lama.roomNo} → ${roomNo} (${roomType})`
      : `${bp.pilgrim.fullName} (${bp.booking.code}) ditugaskan ke kamar ${roomNo} (${roomType})`,
    meta: { bookingPilgrimId: bp.id, roomNo, roomType, hotel: ctx.hotelName ?? null },
  });
  return { moved: Boolean(lama) };
}

export async function hapusRoom(
  db: Db,
  ctx: Actor & { tenantId: number; departureId: number; bookingPilgrimId: number }
): Promise<void> {
  const bp = await muatBookingPilgrim(db, ctx.tenantId, ctx.departureId, ctx.bookingPilgrimId);
  const lama = await db.roomAssignment.findUnique({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
  });
  if (!lama) throw new RoomingException("tidak_ditemukan", "Jamaah belum punya kamar.");
  await db.roomAssignment.delete({ where: { id: lama.id } });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: "ROOM_REMOVED",
    subjectType: "RoomAssignment", subjectId: lama.roomNo,
    summary: `${bp.pilgrim.fullName} (${bp.booking.code}) dilepas dari kamar ${lama.roomNo}`,
    meta: { bookingPilgrimId: bp.id, roomNo: lama.roomNo },
  });
}

// Penugasan bus + kursi. Kursi unik per bus (DB-level @@unique), kapasitas divalidasi server.
export async function tambahBus(
  db: Db,
  ctx: Actor & { tenantId: number; departureId: number; bookingPilgrimId: number; busNo: string; seatNo: number; plateNo?: string | null; driverName?: string | null; capacity?: number }
): Promise<{ moved: boolean }> {
  const busNo = ctx.busNo.trim();
  const capacity = Math.max(ctx.capacity ?? KAPASITAS_BUS_BAWAAN, 1);
  const seatNo = Math.trunc(ctx.seatNo);
  if (!busNo || !Number.isInteger(seatNo) || seatNo < 1 || seatNo > capacity) {
    throw new RoomingException("isi", `Nomor bus wajib diisi; kursi harus 1..${capacity}.`);
  }
  const bp = await muatBookingPilgrim(db, ctx.tenantId, ctx.departureId, ctx.bookingPilgrimId);

  const lama = await db.busAssignment.findUnique({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
  });

  // Kursi diambil jamaah lain pada bus yang sama?
  const kursiDipakai = await db.busAssignment.findFirst({
    where: { tenantId: ctx.tenantId, departureId: ctx.departureId, busNo, seatNo, bookingPilgrimId: { not: bp.id } },
  });
  if (kursiDipakai) {
    throw new RoomingException("kursi_dipakai", `Kursi ${seatNo} pada ${busNo} sudah diambil (penumpang lain).`);
  }
  // Muat bus saat ini TANPA dirinya — pindah antar bus tetap sah bila tujuan ada ruang.
  const busPenuh = lama && lama.busNo === busNo
    ? await db.busAssignment.count({
        where: { tenantId: ctx.tenantId, departureId: ctx.departureId, busNo, bookingPilgrimId: { not: bp.id } },
      })
    : await db.busAssignment.count({ where: { tenantId: ctx.tenantId, departureId: ctx.departureId, busNo } });
  if (busPenuh >= capacity) {
    throw new RoomingException("bus_penuh", `Bus ${busNo} penuh: ${busPenuh}/${capacity} kursi terpakai.`);
  }

  await db.busAssignment.upsert({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
    create: {
      tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id,
      busNo, seatNo, capacity, plateNo: ctx.plateNo?.trim() || null, driverName: ctx.driverName?.trim() || null,
      assignedByName: ctx.actorName, assignedRole: ctx.actorRole,
    },
    update: {
      busNo, seatNo, capacity, plateNo: ctx.plateNo?.trim() || null, driverName: ctx.driverName?.trim() || null,
      assignedByName: ctx.actorName, assignedRole: ctx.actorRole,
    },
  });

  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: lama ? "BUS_MOVED" : "BUS_ASSIGNED",
    subjectType: "BusAssignment", subjectId: `${busNo}:${seatNo}`,
    summary: lama
      ? `${bp.pilgrim.fullName} (${bp.booking.code}) pindah bus ${lama.busNo}/${lama.seatNo} → ${busNo}/${seatNo}`
      : `${bp.pilgrim.fullName} (${bp.booking.code}) ditugaskan ke ${busNo} kursi ${seatNo}`,
    meta: { bookingPilgrimId: bp.id, busNo, seatNo, capacity },
  });
  return { moved: Boolean(lama) };
}

export async function hapusBus(
  db: Db,
  ctx: Actor & { tenantId: number; departureId: number; bookingPilgrimId: number }
): Promise<void> {
  const bp = await muatBookingPilgrim(db, ctx.tenantId, ctx.departureId, ctx.bookingPilgrimId);
  const lama = await db.busAssignment.findUnique({
    where: { tenantId_departureId_bookingPilgrimId: { tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: bp.id } },
  });
  if (!lama) throw new RoomingException("tidak_ditemukan", "Jamaah belum ditugaskan ke bus.");
  await db.busAssignment.delete({ where: { id: lama.id } });
  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: "BUS_REMOVED",
    subjectType: "BusAssignment", subjectId: `${lama.busNo}:${lama.seatNo}`,
    summary: `${bp.pilgrim.fullName} (${bp.booking.code}) dilepas dari ${lama.busNo} kursi ${lama.seatNo}`,
    meta: { bookingPilgrimId: bp.id, busNo: lama.busNo, seatNo: lama.seatNo },
  });
}

// Ringkasan untuk halaman rooming: baris per jamaah + okupansi kamar + muatan bus.
export type RingkasanRooming = {
  baris: {
    bookingPilgrimId: number;
    pilgrimName: string;
    bookingCode: string;
    passengerType: string;
    roomNo: string | null;
    roomType: string | null;
    busNo: string | null;
    seatNo: number | null;
  }[];
  kamar: { roomNo: string; roomType: string; terisi: number; kapasitas: number }[];
  bus: { busNo: string; terisi: number; capacity: number; plateNo: string | null }[];
  belumKamar: number;
  belumBus: number;
};

export async function ringkasRooming(db: Db, tenantId: number, departureId: number): Promise<RingkasanRooming> {
  const baris = await db.bookingPilgrim.findMany({
    where: { status: "ikut", booking: { tenantId, departureId } },
    include: {
      pilgrim: { select: { fullName: true } },
      booking: { select: { code: true } },
    },
    orderBy: [{ booking: { code: "asc" } }, { id: "asc" }],
  });
  const rooms = await db.roomAssignment.findMany({ where: { tenantId, departureId } });
  const buses = await db.busAssignment.findMany({ where: { tenantId, departureId }, orderBy: [{ busNo: "asc" }, { seatNo: "asc" }] });

  const roomByBp = new Map(rooms.map((r) => [r.bookingPilgrimId, r]));
  const busByBp = new Map(buses.map((b) => [b.bookingPilgrimId, b]));

  const kamarMap = new Map<string, { roomNo: string; roomType: string; terisi: number }>();
  for (const r of rooms) {
    const e = kamarMap.get(r.roomNo) ?? { roomNo: r.roomNo, roomType: r.roomType, terisi: 0 };
    e.terisi += 1;
    kamarMap.set(r.roomNo, e);
  }
  const busMap = new Map<string, { busNo: string; terisi: number; capacity: number; plateNo: string | null }>();
  for (const b of buses) {
    const e = busMap.get(b.busNo) ?? { busNo: b.busNo, terisi: 0, capacity: b.capacity, plateNo: b.plateNo };
    e.terisi += 1;
    if (!e.plateNo && b.plateNo) e.plateNo = b.plateNo;
    busMap.set(b.busNo, e);
  }

  return {
    baris: baris.map((bp) => ({
      bookingPilgrimId: bp.id,
      pilgrimName: bp.pilgrim.fullName,
      bookingCode: bp.booking.code,
      passengerType: bp.passengerType,
      roomNo: roomByBp.get(bp.id)?.roomNo ?? null,
      roomType: roomByBp.get(bp.id)?.roomType ?? null,
      busNo: busByBp.get(bp.id)?.busNo ?? null,
      seatNo: busByBp.get(bp.id)?.seatNo ?? null,
    })),
    kamar: [...kamarMap.values()]
      .map((k) => ({ ...k, kapasitas: KAPASITAS_KAMAR[k.roomType] ?? 0 }))
      .sort((a, b) => a.roomNo.localeCompare(b.roomNo)),
    bus: [...busMap.values()].sort((a, b) => a.busNo.localeCompare(b.busNo)),
    belumKamar: baris.filter((bp) => !roomByBp.has(bp.id)).length,
    belumBus: baris.filter((bp) => !busByBp.has(bp.id)).length,
  };
}

// Ekspor CSV rooming (BOM + pemisah ";" selaras ekspor lain — Excel Indonesia langsung benar).
export function csvRooming(r: RingkasanRooming, departureCode: string): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [
    `# MHUTU rooming ${departureCode} — diekspor ${new Date().toISOString()}`,
    ["Booking", "Jamaah", "Tipe", "Kamar", "Jenis", "Hotel", "Bus", "Kursi"].join(";"),
  ];
  for (const b of r.baris) {
    lines.push([b.bookingCode, b.pilgrimName, b.passengerType, b.roomNo, b.roomType, "", b.busNo, b.seatNo].map(esc).join(";"));
  }
  lines.push(["TOTAL", String(r.baris.length), "", `${r.belumKamar} belum kamar`, "", "", `${r.belumBus} belum bus`, ""].map(esc).join(";"));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
