import { createHash } from "crypto";
import type { PrismaClient, Prisma } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

// ===== Batch 4.5 — Audit trail TAMPER-EVIDENT (blueprint §5.5, §10) =====
// Setiap event audit baru dirantai: hash = sha256(prevHash | entryNo | kanonik-field).
// Baris lama TIDAK PERNAH diubah; koreksi = event baru. Baris legacy (sebelum Batch 4.5)
// tidak memiliki hash dan dihitung sebagai "legacy" saat verifikasi rantai.

const GENESIS = "GENESIS";

function canonicalLine(tenantId: number, entryNo: number, d: {
  actorName: string;
  actorRole: string;
  actionCode: string;
  subjectType: string;
  subjectId?: string | number | null;
  summary: string;
  correlationId: string;
  occurredAt: Date;
  meta?: string | null;
}, prevHash: string): string {
  return [
    "mhutu-audit-v1",
    tenantId,
    entryNo,
    prevHash,
    d.actorName,
    d.actorRole,
    d.actionCode,
    d.subjectType,
    d.subjectId != null ? String(d.subjectId) : "",
    d.summary,
    d.correlationId,
    d.occurredAt.toISOString(),
    d.meta ?? "",
  ].join("|");
}

export function hashAuditLine(tenantId: number, entryNo: number, d: Parameters<typeof canonicalLine>[2], prevHash: string): string {
  return createHash("sha256").update(canonicalLine(tenantId, entryNo, d, prevHash)).digest("hex");
}

// Audit event append-only + hash chain — dibuat dalam transaksi yang sama dengan mutasi domain.
export async function logAudit(
  client: Db,
  data: {
    tenantId: number;
    actorName: string;
    actorRole: string;
    actionCode: string;
    subjectType: string;
    subjectId?: string | number | null;
    summary: string;
    meta?: Record<string, unknown>;
  }
) {
  // Ambil ujung rantai tenant (baris terakhir yang sudah ber-hash).
  const last = await client.auditEvent.findFirst({
    where: { tenantId: data.tenantId, hash: { not: null } },
    orderBy: { entryNo: "desc" },
    select: { entryNo: true, hash: true },
  });
  const entryNo = (last?.entryNo ?? 0) + 1;
  const prevHash = last?.hash ?? GENESIS;
  const meta = data.meta ? JSON.stringify(data.meta) : null;

  const row = await client.auditEvent.create({
    data: {
      tenantId: data.tenantId,
      actorName: data.actorName,
      actorRole: data.actorRole,
      actionCode: data.actionCode,
      subjectType: data.subjectType,
      subjectId: data.subjectId != null ? String(data.subjectId) : null,
      summary: data.summary,
      meta,
    },
  });

  const hash = hashAuditLine(data.tenantId, entryNo, row, prevHash);
  await client.auditEvent.update({
    where: { id: row.id },
    data: { prevHash, hash, entryNo },
  });
  return row.id;
}

// Verifikasi rantai hash per tenant: hitung ulang seluruh baris ber-hash.
// Hasil deterministik — dipakai di halaman audit dan script verifikasi.
export async function verifyAuditChain(client: Db, tenantId: number): Promise<{
  ok: boolean;
  checked: number;
  legacy: number;
  firstBrokenEntryNo: number | null;
  reason: string;
}> {
  const events = await client.auditEvent.findMany({
    where: { tenantId, hash: { not: null } },
    orderBy: { entryNo: "asc" },
  });
  const legacy = await client.auditEvent.count({ where: { tenantId, hash: null } });

  let expectedPrev = GENESIS;
  for (const e of events) {
    if (e.prevHash !== expectedPrev) {
      return { ok: false, checked: events.length, legacy, firstBrokenEntryNo: e.entryNo, reason: `prevHash tidak menyambung pada entryNo ${e.entryNo}` };
    }
    const recomputed = hashAuditLine(tenantId, e.entryNo!, e, e.prevHash!);
    if (recomputed !== e.hash) {
      return { ok: false, checked: events.length, legacy, firstBrokenEntryNo: e.entryNo, reason: `hash tidak cocok pada entryNo ${e.entryNo} (baris dimodifikasi setelah posting)` };
    }
    expectedPrev = e.hash!;
  }
  return { ok: true, checked: events.length, legacy, firstBrokenEntryNo: null, reason: "rantai utuh" };
}

// Transactional outbox — event disimpan atomik bersama mutasi (baseline Developer Pack).
export async function emitOutbox(
  client: Db,
  data: {
    tenantId: number;
    aggregateType: string;
    aggregateId: string | number;
    eventType: string;
    payload: Record<string, unknown>;
    status?: string;
  }
) {
  await client.outboxEvent.create({
    data: {
      tenantId: data.tenantId,
      aggregateType: data.aggregateType,
      aggregateId: String(data.aggregateId),
      eventType: data.eventType,
      payload: JSON.stringify(data.payload),
      status: data.status ?? "pending",
    },
  });
}
