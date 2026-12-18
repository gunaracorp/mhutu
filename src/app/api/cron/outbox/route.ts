// Batch 6 (ADR-030) — Endpoint pengurasan outbox untuk cron shared hosting.
// POST dengan header x-cron-secret === env CRON_SECRET (rahasia HANYA env, bukan DB).
// Tanpa CRON_SECRET terkonfigurasi → 503 (fitur nonaktif, bukan terbuka).
// GET/PUT/DELETE → 405. Jawaban JSON ringkas: jumlah diproses/terkirim/ulang/dead.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { kurasOutbox } from "@/lib/notifikasi-adapter";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

function tolak(status: number, kode: string, pesan: string) {
  return NextResponse.json({ ok: false, kode, pesan }, { status });
}

export async function POST(request: Request) {
  const rahasia = process.env.CRON_SECRET;
  if (!rahasia || rahasia.length < 8) {
    return tolak(503, "cron_belum_dikonfigurasi", "CRON_SECRET belum diatur di environment — pengurasan outbox nonaktif.");
  }
  const diberikan = request.headers.get("x-cron-secret") ?? "";
  if (diberikan !== rahasia) {
    return tolak(401, "rahasia_salah", "Header x-cron-secret tidak cocok.");
  }

  let body: { tenantId?: number } = {};
  try {
    body = (await request.json()) as { tenantId?: number };
  } catch {
    // body kosong diizinkan — kuras semua tenant
  }
  const tenantId = Number.isInteger(body?.tenantId) ? body.tenantId : undefined;

  const ringkas = await kurasOutbox(db, { tenantId });

  // Audit hanya untuk kuras per-tenant (FK AuditEvent menuntut tenant nyata).
  if (tenantId) {
    await logAudit(db, {
      tenantId,
      actorName: "cron-outbox",
      actorRole: "SISTEM",
      actionCode: "OUTBOX_DRAIN",
      subjectType: "OutboxEvent",
      subjectId: String(tenantId),
      summary: `Kuras outbox: ${ringkas.diproses} diproses (terkirim ${ringkas.terkirim}, ulang ${ringkas.ulang}, dead ${ringkas.dead}, lewati ${ringkas.lewati}) — mode ${ringkas.mode}`,
      meta: { ...ringkas },
    });
  }

  return NextResponse.json({ ok: true, ...ringkas }, { status: 200 });
}

export function GET() {
  return tolak(405, "metode_tak_diizinkan", "Gunakan POST dengan header x-cron-secret.");
}

export const PUT = GET;
export const DELETE = GET;
