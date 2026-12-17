import type { PrismaClient, Prisma } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

// Audit event append-only — dibuat dalam transaksi yang sama dengan mutasi domain.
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
  await client.auditEvent.create({
    data: {
      tenantId: data.tenantId,
      actorName: data.actorName,
      actorRole: data.actorRole,
      actionCode: data.actionCode,
      subjectType: data.subjectType,
      subjectId: data.subjectId != null ? String(data.subjectId) : null,
      summary: data.summary,
      meta: data.meta ? JSON.stringify(data.meta) : null,
    },
  });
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
