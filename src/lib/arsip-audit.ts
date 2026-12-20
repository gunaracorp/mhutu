// ============================================================
// Batch 11 (ADR-048) — Arsip audit bundel terpisah (SNAPSHOT, bukan penghapusan)
// ============================================================
// AuditEvent tetap APPEND-ONLY & IMMUTABLE (ADR-045) — arsip TIDAK menyentuhnya.
// Arsip = snapshot berversi rentang entryNo (JSON kanonik) + jangkar rantai
// (firstEntryNo/lastEntryNo/lastHash) + sha256 payload. Keutuhan rentang dapat
// diverifikasi mandiri DI LUAR database hidup (portabilitas ke auditor/regulator).
// Fungsi murni dipisah agar bisa di-mirror di scripts/verify-batch11.mjs.
import { createHash } from "crypto";

export type BarisArsip = {
  entryNo: number;
  occurredAt: string; // ISO
  actorName: string;
  actorRole: string;
  actionCode: string;
  subjectType: string;
  subjectId: string | null;
  summary: string;
  prevHash: string | null;
  hash: string | null;
};

// Payload kanonik: urut entryNo naik, field urutan tetap (JSON.stringify stabil
// karena urutan properti objek literal deterministik).
export function payloadArsip(events: BarisArsip[]): string {
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  return JSON.stringify(urut);
}

export function sha256Payload(payload: string): string {
  return createHash("sha256").update(payload).digest("hex");
}

export type IkhtisarArsip = {
  firstEntryNo: number;
  lastEntryNo: number;
  eventCount: number;
  lastHash: string;
  payloadSha256: string;
};

// Ikhtisar dari rentang event — dipakai server action & mirror verifikasi.
export function ikhtisarArsip(events: BarisArsip[]): IkhtisarArsip {
  if (events.length === 0) {
    return { firstEntryNo: 0, lastEntryNo: 0, eventCount: 0, lastHash: "", payloadSha256: sha256Payload("[]") };
  }
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  return {
    firstEntryNo: urut[0].entryNo,
    lastEntryNo: urut[urut.length - 1].entryNo,
    eventCount: urut.length,
    lastHash: urut[urut.length - 1].hash ?? "",
    payloadSha256: sha256Payload(payloadArsip(urut)),
  };
}

export type HasilVerifikasiArsip =
  | { ok: true; eventCount: number; reason: "arsip utuh" }
  | { ok: false; eventCount: number; reason: string };

// Verifikasi mandiri: rekomputasi sha256 payload + cocokkan jangkar rantai.
// events = baris audit DARI DB pada rentang arsip; arsip = baris AuditArchive.
export function verifikasiArsip(
  arsip: { firstEntryNo: number; lastEntryNo: number; eventCount: number; lastHash: string; payloadSha256: string },
  events: BarisArsip[]
): HasilVerifikasiArsip {
  const urut = [...events].sort((a, b) => a.entryNo - b.entryNo);
  if (urut.length !== arsip.eventCount) {
    return { ok: false, eventCount: urut.length, reason: `jumlah event ${urut.length} ≠ ${arsip.eventCount}` };
  }
  if (urut.length === 0) return { ok: false, eventCount: 0, reason: "arsip kosong" };
  if (urut[0].entryNo !== arsip.firstEntryNo || urut[urut.length - 1].entryNo !== arsip.lastEntryNo) {
    return { ok: false, eventCount: urut.length, reason: "rentang entryNo tidak cocok" };
  }
  if ((urut[urut.length - 1].hash ?? "") !== arsip.lastHash) {
    return { ok: false, eventCount: urut.length, reason: "jangkar hash ujung tidak cocok" };
  }
  const sha = sha256Payload(payloadArsip(urut));
  if (sha !== arsip.payloadSha256) {
    return { ok: false, eventCount: urut.length, reason: "payload berubah sejak arsip dibuat" };
  }
  return { ok: true, eventCount: urut.length, reason: "arsip utuh" };
}

// Validasi label arsip: huruf/angka/tanda hubung/titik bawah, 3–40 char —
// mencegah label spoofing yang menyerupai arsip bawaan.
export function labelArsipValid(label: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,39}$/i.test(String(label ?? "").trim());
}
