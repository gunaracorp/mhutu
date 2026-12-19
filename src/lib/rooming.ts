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

// Fix Batch 8 (bug Batch 7 ter-expose uji): jamaah dari booking DRAFT tidak dianggap
// ikut rooming — konsisten dengan seed & readiness (status final saja). Tanpa ini,
// halaman rooming menghitung pax draft sebagai "belum kamar" dan auto-assign
// menempatkan booking yang belum final.
const STATUS_BOOKING_ROOMING = ["pending_payment", "confirmed", "completed"];

async function muatBookingPilgrim(
  db: Db,
  tenantId: number,
  departureId: number,
  bookingPilgrimId: number
) {
  const bp = await db.bookingPilgrim.findFirst({
    where: { id: bookingPilgrimId, booking: { tenantId, departureId } },
    include: { pilgrim: { select: { fullName: true } }, booking: { select: { code: true, status: true } } },
  });
  if (!bp) {
    throw new RoomingException("tidak_ditemukan", "Jamaah tidak ditemukan pada keberangkatan ini.");
  }
  if (!STATUS_BOOKING_ROOMING.includes(bp.booking.status)) {
    throw new RoomingException("draft", "Booking belum final (draft) — selesaikan booking sebelum rooming.");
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
    where: { status: "ikut", booking: { tenantId, departureId, status: { in: STATUS_BOOKING_ROOMING } } },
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

// ===== Batch 8 (ADR-035) — Auto-assign kamar berbasis gender =====
// Deterministik & aman kapasitas: hanya jamaah "ikut" TANPA kamar yang diproses.
// Gender L → kelompok "pria", P → "wanita"; jamaah tanpa gender DILEWATI
// (sistem tidak menebak — dilaporkan agar diisi manual). Kamar existing yang
// seluruh penghuninya satu gender diisi dulu, sisanya buka kamar baru
// bernomor {prefix}{01,02,...}. Kapasitas tetap HARD LIMIT (memakai tambahRoom).
export type HasilAutoAssign = {
  ditempatkan: number;
  dilewati: { nama: string; alasan: string }[];
  kamarBaru: string[];
};

export async function autoAssignKamar(
  db: Db,
  ctx: Actor & { tenantId: number; departureId: number; roomType: string; prefix?: string; hotelName?: string | null }
): Promise<HasilAutoAssign> {
  const roomType = ctx.roomType.trim();
  if (!KAPASITAS_KAMAR[roomType]) {
    throw new RoomingException("isi", "Jenis kamar wajib double/triple/quad.");
  }
  const prefix = (ctx.prefix?.trim() || "K-").replace(/[;"\n]/g, ""); // aman utk CSV
  const baris = await db.bookingPilgrim.findMany({
    where: { status: "ikut", booking: { tenantId: ctx.tenantId, departureId: ctx.departureId, status: { in: STATUS_BOOKING_ROOMING } } },
    include: { pilgrim: { select: { fullName: true, gender: true } }, booking: { select: { code: true } } },
    orderBy: [{ booking: { code: "asc" } }, { id: "asc" }],
  });
  const rooms = await db.roomAssignment.findMany({ where: { tenantId: ctx.tenantId, departureId: ctx.departureId } });
  const sudahKamar = new Set(rooms.map((r) => r.bookingPilgrimId));

  // Gender penghuni existing per kamar — untuk memilih kamar tujuan yang cocok.
  const genderBp = new Map<number, string | null>();
  for (const b of baris) genderBp.set(b.id, b.pilgrim.gender ?? null);
  const penghuniKamar = new Map<string, { genderSet: Set<string>; terisi: number }>();
  for (const r of rooms) {
    const e = penghuniKamar.get(r.roomNo) ?? { genderSet: new Set<string>(), terisi: 0 };
    const g = genderBp.get(r.bookingPilgrimId);
    if (g === "L" || g === "P") e.genderSet.add(g);
    e.terisi += 1;
    penghuniKamar.set(r.roomNo, e);
  }

  const kelompok: { pria: typeof baris; wanita: typeof baris; tanpaGender: typeof baris } = {
    pria: [], wanita: [], tanpaGender: [],
  };
  for (const b of baris) {
    if (sudahKamar.has(b.id)) continue; // sudah dikamar — auto-assign tidak mengubah
    const g = b.pilgrim.gender ?? null;
    if (g === "L") kelompok.pria.push(b);
    else if (g === "P") kelompok.wanita.push(b);
    else kelompok.tanpaGender.push(b);
  }

  const hasil: HasilAutoAssign = { ditempatkan: 0, dilewati: [], kamarBaru: [] };
  for (const b of kelompok.tanpaGender) {
    hasil.dilewati.push({ nama: `${b.pilgrim.fullName} (${b.booking.code})`, alasan: "gender belum diisi" });
  }

  // Nomor kamar baru mulai setelah prefix terbesar yang sudah ada.
  let seq = 1;
  for (const r of rooms) {
    if (r.roomNo.startsWith(prefix)) {
      const n = Number.parseInt(r.roomNo.slice(prefix.length), 10);
      if (Number.isFinite(n)) seq = Math.max(seq, n + 1);
    }
  }

  const proses = async (grup: typeof baris, gender: "L" | "P") => {
    for (const b of grup) {
      // 1) kamar existing satu-gender yang cocok dan masih ada ruang
      let target: string | null = null;
      const kamarUrut = [...penghuniKamar.entries()].sort((a, b2) => a[0].localeCompare(b2[0]));
      for (const [roomNo, e] of kamarUrut) {
        const kap = KAPASITAS_KAMAR[rooms.find((r) => r.roomNo === roomNo)?.roomType ?? ""];
        if (kap == null) continue;
        if (e.terisi >= kap) continue;
        if (e.genderSet.size === 1 && e.genderSet.has(gender)) { target = roomNo; break; }
      }
      // 2) buka kamar baru
      let baru = false;
      if (!target) {
        target = `${prefix}${String(seq).padStart(2, "0")}`;
        seq += 1;
        baru = true;
      }
      await tambahRoom(db, {
        tenantId: ctx.tenantId, departureId: ctx.departureId, bookingPilgrimId: b.id,
        roomNo: target, roomType,
        hotelName: ctx.hotelName ?? null,
        actorName: ctx.actorName, actorRole: ctx.actorRole,
      });
      if (baru) {
        hasil.kamarBaru.push(target);
        penghuniKamar.set(target, { genderSet: new Set([gender]), terisi: 1 });
      } else {
        const e = penghuniKamar.get(target)!;
        e.terisi += 1;
        e.genderSet.add(gender);
      }
      hasil.ditempatkan += 1;
    }
  };
  await proses(kelompok.pria, "L");
  await proses(kelompok.wanita, "P");

  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: "ROOM_AUTO_RUN",
    subjectType: "Departure", subjectId: String(ctx.departureId),
    summary: `Auto-assign kamar: ${hasil.ditempatkan} jamaah ditempatkan (${hasil.kamarBaru.length} kamar baru), ${hasil.dilewati.length} dilewati tanpa gender`,
    meta: { roomType, ditempatkan: hasil.ditempatkan, dilewati: hasil.dilewati.length, kamarBaru: hasil.kamarBaru },
  });
  return hasil;
}

// ===== Batch 8 (ADR-035) — Duplikasi rooming antar keberangkatan =====
// Menyalin penugasan kamar (+opsional bus) dari keberangkatan sumber ke target
// untuk jamaah yang ada di KEDUANYA. Duplikasi = USULAN AWAL, bukan override:
// jamaah yang di target sudah punya kamar/bus DILEWATI; konflik kapasitas/kursi
// dilaporkan per baris — hard limit TIDAK pernah dilewati (memakai tambahRoom/
// tambahBus yang sama dengan input manual).
export type HasilDuplikasi = {
  kamar: number;
  bus: number;
  dilewati: { nama: string; alasan: string }[];
};

export async function duplikasiRooming(
  db: Db,
  ctx: Actor & { tenantId: number; fromDepartureId: number; toDepartureId: number; sertakanBus?: boolean }
): Promise<HasilDuplikasi> {
  if (ctx.fromDepartureId === ctx.toDepartureId) {
    throw new RoomingException("sama", "Keberangkatan sumber dan target tidak boleh sama.");
  }
  const srcRooms = await db.roomAssignment.findMany({
    where: { tenantId: ctx.tenantId, departureId: ctx.fromDepartureId },
    include: { bookingPilgrim: { include: { pilgrim: { select: { fullName: true } } } } },
    orderBy: [{ roomNo: "asc" }, { id: "asc" }],
  });
  const srcBuses: Array<{ busNo: string; seatNo: number; capacity: number; plateNo: string | null; driverName: string | null; bookingPilgrim: { pilgrimId: number } }> = ctx.sertakanBus
    ? await db.busAssignment.findMany({
        where: { tenantId: ctx.tenantId, departureId: ctx.fromDepartureId },
        include: { bookingPilgrim: { select: { pilgrimId: true } } },
        orderBy: [{ busNo: "asc" }, { seatNo: "asc" }],
      })
    : [];
  if (srcRooms.length === 0) {
    throw new RoomingException("kosong", "Keberangkatan sumber belum punya penugasan kamar.");
  }

  // Jamaah "ikut" di target, dipetakan per pilgrimId.
  const targetPax = await db.bookingPilgrim.findMany({
    where: { status: "ikut", booking: { tenantId: ctx.tenantId, departureId: ctx.toDepartureId, status: { in: STATUS_BOOKING_ROOMING } } },
    include: { pilgrim: { select: { fullName: true } }, booking: { select: { code: true } } },
  });
  const targetByPilgrim = new Map(targetPax.map((t) => [t.pilgrimId, t]));
  const sudahKamar = new Set(
    (await db.roomAssignment.findMany({ where: { tenantId: ctx.tenantId, departureId: ctx.toDepartureId } })).map((r) => r.bookingPilgrimId)
  );
  const sudahBus = ctx.sertakanBus
    ? new Set(
        (await db.busAssignment.findMany({ where: { tenantId: ctx.tenantId, departureId: ctx.toDepartureId } })).map((b) => b.bookingPilgrimId)
      )
    : new Set<number>();

  const hasil: HasilDuplikasi = { kamar: 0, bus: 0, dilewati: [] };
  const diproses = new Set<number>();

  for (const sr of srcRooms) {
    const t = targetByPilgrim.get(sr.bookingPilgrim.pilgrimId);
    const label = `${sr.bookingPilgrim.pilgrim.fullName}${t ? ` (${t.booking.code})` : ""}`;
    if (!t) {
      hasil.dilewati.push({ nama: label, alasan: "tidak ikut di keberangkatan target" });
      continue;
    }
    if (sudahKamar.has(t.id)) {
      hasil.dilewati.push({ nama: label, alasan: "di target sudah punya kamar" });
      continue;
    }
    try {
      await tambahRoom(db, {
        tenantId: ctx.tenantId, departureId: ctx.toDepartureId, bookingPilgrimId: t.id,
        roomNo: sr.roomNo, roomType: sr.roomType, hotelName: sr.hotelName,
        actorName: ctx.actorName, actorRole: ctx.actorRole,
      });
      sudahKamar.add(t.id);
      hasil.kamar += 1;
      diproses.add(t.id);
    } catch (e) {
      if (e instanceof RoomingException) {
        hasil.dilewati.push({ nama: label, alasan: e.kode === "kamar_penuh" ? "kamar tujuan penuh" : e.kode });
        continue;
      }
      throw e;
    }
  }

  if (ctx.sertakanBus) {
    for (const sb of srcBuses) {
      const t = targetByPilgrim.get(sb.bookingPilgrim.pilgrimId);
      if (!t || !diproses.has(t.id) || sudahBus.has(t.id)) continue;
      try {
        await tambahBus(db, {
          tenantId: ctx.tenantId, departureId: ctx.toDepartureId, bookingPilgrimId: t.id,
          busNo: sb.busNo, seatNo: sb.seatNo, capacity: sb.capacity,
          plateNo: sb.plateNo, driverName: sb.driverName,
          actorName: ctx.actorName, actorRole: ctx.actorRole,
        });
        sudahBus.add(t.id);
        hasil.bus += 1;
      } catch (e) {
        if (e instanceof RoomingException) {
          hasil.dilewati.push({ nama: t.pilgrim.fullName, alasan: e.kode === "kursi_dipakai" ? "kursi target dipakai" : e.kode });
          continue;
        }
        throw e;
      }
    }
  }

  await logAudit(db, {
    tenantId: ctx.tenantId,
    actorName: ctx.actorName, actorRole: ctx.actorRole,
    actionCode: "ROOMING_DUPLICATED",
    subjectType: "Departure", subjectId: String(ctx.toDepartureId),
    summary: `Duplikasi rooming dari keberangkatan #${ctx.fromDepartureId}: ${hasil.kamar} kamar${ctx.sertakanBus ? ` + ${hasil.bus} bus` : ""}, ${hasil.dilewati.length} dilewati`,
    meta: { from: ctx.fromDepartureId, to: ctx.toDepartureId, kamar: hasil.kamar, bus: hasil.bus, dilewati: hasil.dilewati.length },
  });
  return hasil;
}
