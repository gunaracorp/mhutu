// Batch 10 (ADR-045) — Endpoint purge retensi untuk cron shared hosting.
// POST dengan header x-cron-secret === env CRON_SECRET (rahasia HANYA env, bukan DB).
// Tanpa CRON_SECRET terkonfigurasi → 503 (fitur nonaktif, bukan terbuka).
// Secret salah → 401. GET/PUT/DELETE → 405. Idempoten: purge ulang = kandidat 0.
// Audit & jurnal TIDAK PERNAH disentuh — hanya data siklus pendek (outbox selesai,
// OTP kedaluwarsa, notifikasi terbaca) sesuai jendela retensi per tenant.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jalankanPurge } from "@/lib/retensi";
import { logAudit } from "@/lib/audit";
import { RETENSI_DEFAULT_HARI } from "@/lib/retensi";

export const dynamic = "force-dynamic";

function tolak(status: number, kode: string, pesan: string) {
  return NextResponse.json({ ok: false, kode, pesan }, { status });
}

function ambilIntNilaiEfektif(rows: Array<{ key: string; value: string; effectiveFrom: Date }>, key: string, now: Date, fallback: number): number {
  const kandidat = rows
    .filter((r) => r.key === key && r.effectiveFrom.getTime() <= now.getTime())
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  const n = Number(kandidat[0]?.value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export async function POST(request: Request) {
  const rahasia = process.env.CRON_SECRET;
  if (!rahasia || rahasia.length < 8) {
    return tolak(503, "cron_belum_dikonfigurasi", "CRON_SECRET belum diatur di environment — purge retensi nonaktif.");
  }
  const diberikan = request.headers.get("x-cron-secret") ?? "";
  if (diberikan !== rahasia) {
    return tolak(401, "rahasia_salah", "Header x-cron-secret tidak cocok.");
  }

  let body: { tenantId?: number; dryRun?: boolean } = {};
  try {
    body = (await request.json()) as { tenantId?: number; dryRun?: boolean };
  } catch {
    // body kosong diizinkan — proses semua tenant
  }

  const now = new Date();
  const tenants = Number.isInteger(body?.tenantId)
    ? await db.tenant.findMany({ where: { id: body.tenantId }, select: { id: true } })
    : await db.tenant.findMany({ where: { status: { not: "closed" } }, select: { id: true } });

  const rekap = [];
  for (const t of tenants) {
    const cfg = await db.configItem.findMany({ where: { tenantId: t.id }, select: { key: true, value: true, effectiveFrom: true } });
    const jendela = {
      outbox: ambilIntNilaiEfektif(cfg, "retensi_outbox_hari", now, RETENSI_DEFAULT_HARI.outbox),
      otp: ambilIntNilaiEfektif(cfg, "retensi_otp_hari", now, RETENSI_DEFAULT_HARI.otp),
      notif: ambilIntNilaiEfektif(cfg, "retensi_notifikasi_hari", now, RETENSI_DEFAULT_HARI.notif),
    };
    const hasil = await jalankanPurge(db, (data) => logAudit(db, data), {
      tenantId: t.id,
      jendela,
      now,
      dryRun: body?.dryRun === true,
      mode: "cron",
      actorName: "cron-purge",
    });
    rekap.push({ tenantId: t.id, ...hasil });
  }

  return NextResponse.json(
    {
      ok: true,
      mode: body?.dryRun === true ? "dry-run" : "purge",
      tenant: rekap.length,
      rekap,
    },
    { status: 200 }
  );
}

export function GET() {
  return tolak(405, "metode_tak_diizinkan", "Gunakan POST dengan header x-cron-secret.");
}

export const PUT = GET;
export const DELETE = GET;
