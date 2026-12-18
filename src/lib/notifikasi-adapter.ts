// Batch 6 (ADR-030) — Adapter notifikasi email/WA + pengurasan outbox.
// Prinsip: outbox tetap sumber kebenaran; adapter hanya pengirim. Tanpa adapter
// terkonfigurasi = mode dry-run (status delivered + catatan dry-run, TIDAK mengirim).
// Rahasia (SMTP/gateway) HANYA dari environment — tidak pernah tersimpan di DB.
import type { PrismaClient, Prisma } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

// ===== Resolusi adapter (konfigurasi per tenant via ConfigItem, fallback env) =====
export type AdapterNotif = {
  email: "none" | "smtp" | "http";
  wa: "none" | "http";
  mode: "dry-run" | "aktif";
};

export function resolusiAdapter(emailAdapter: string, waAdapter: string): AdapterNotif {
  const email = ["smtp", "http"].includes(emailAdapter) ? (emailAdapter as "smtp" | "http") : "none";
  const wa = waAdapter === "http" ? "http" : "none";
  return { email, wa, mode: email === "none" && wa === "none" ? "dry-run" : "aktif" };
}

// ===== Template pesan deterministik (tanpa LLM, tanpa angka dari AI) =====
export function templatePesan(eventType: string, payload: Record<string, unknown>): { judul: string; isi: string } | null {
  switch (eventType) {
    case "PORTAL_OTP_ISSUED":
      return {
        judul: "Kode akses portal MHUTU",
        isi: `Kode akses portal Anda telah diterbitkan untuk ${String(payload.subjectRef ?? "")} (nomor ${String(payload.maskedPhone ?? "")}). Berlaku 5 menit. Jangan bagikan kode kepada siapa pun — pendamping Anda tidak akan pernah meminta kode ini.`,
      };
    case "PORTAL_UPLOAD":
      return {
        judul: "Dokumen baru diunggah via portal",
        isi: `Jamaah ${String(payload.bookingCode ?? "")} mengunggah dokumen ${String(payload.docType ?? "")} — menunggu verifikasi staf operasional.`,
      };
    case "NOTIF_EKSEPSI":
      return {
        judul: "Eksepsi perlu tindakan",
        isi: `Terdapat eksepsi pada ${String(payload.refType ?? "")} ${String(payload.refId ?? "")}: ${String(payload.summary ?? "")}. Buka modul terkait untuk penanganan.`,
      };
    default:
      return null;
  }
}

// ===== Keputusan pengurasan per baris (murni, mirrorable) =====
export const OUTBOX_MAKS_PERCOBAAN = 5;
export const OUTBACKOFF_MENIT = 15;

export type KeputusanOutbox =
  | { aksi: "kirim"; status: "delivered"; catatan: string }
  | { aksi: "ulang"; backoffMenit: number; catatan: string }
  | { aksi: "dead"; status: "dead_letter"; catatan: string }
  | { aksi: "lewati"; catatan: string };

export function putuskanOutbox(row: { attempts: number; eventType: string; availableAt: Date }, adapter: AdapterNotif, now: Date): KeputusanOutbox {
  if (row.attempts >= OUTBOX_MAKS_PERCOBAAN) {
    return { aksi: "dead", status: "dead_letter", catatan: `melebihi ${OUTBOX_MAKS_PERCOBAAN} percobaan` };
  }
  if (row.availableAt.getTime() > now.getTime()) {
    return { aksi: "lewati", catatan: "belum jatuh tempo tersedia" };
  }
  // Tanpa adapter (dry-run): ditandai delivered dengan catatan eksplisit — bukan
  // pengiriman sungguhan; produksi wajib mengatur notif_email_adapter/notif_wa_adapter.
  if (adapter.mode === "dry-run") {
    return { aksi: "kirim", status: "delivered", catatan: "dry-run: tanpa adapter terkonfigurasi" };
  }
  // Adapter aktif: pengiriman nyata dilakukan worker dengan kredensial env.
  // Pada prototype, percobaan jaringan selalu gagal → ulang dengan backoff.
  return { aksi: "ulang", backoffMenit: OUTBACKOFF_MENIT, catatan: "adapter aktif — pengiriman nyata dijalankan worker produksi" };
}

// ===== Pengurasan outbox (dipanggil /api/cron/outbox dengan rahasia cron) =====
export async function kurasOutbox(
  db: Db,
  opts: { tenantId?: number; limit?: number; adapterOverride?: AdapterNotif }
): Promise<{ diproses: number; terkirim: number; ulang: number; dead: number; lewati: number; mode: string }> {
  const now = new Date();
  const rows = await db.outboxEvent.findMany({
    where: {
      status: { in: ["pending", "processing"] },
      ...(opts.tenantId ? { tenantId: opts.tenantId } : {}),
    },
    orderBy: { availableAt: "asc" },
    take: opts.limit ?? 50,
  });

  const ringkas = { diproses: 0, terkirim: 0, ulang: 0, dead: 0, lewati: 0, mode: "-" };

  for (const row of rows) {
    // Adapter dari konfigurasi tenant (versi efektif), fallback "none".
    const cfg = await db.configItem.findMany({ where: { tenantId: row.tenantId, key: { in: ["notif_email_adapter", "notif_wa_adapter"] } } });
    const emailAd = cfg.find((c) => c.key === "notif_email_adapter" && c.effectiveFrom <= now)?.value ?? "none";
    const waAd = cfg.find((c) => c.key === "notif_wa_adapter" && c.effectiveFrom <= now)?.value ?? "none";
    const adapter = opts.adapterOverride ?? resolusiAdapter(emailAd, waAd);
    ringkas.mode = adapter.mode;

    const keputusan = putuskanOutbox(row, adapter, now);
    ringkas.diproses += 1;

    if (keputusan.aksi === "kirim") {
      await db.outboxEvent.update({
        where: { id: row.id },
        data: { status: keputusan.status, attempts: { increment: 1 }, processedAt: now, lastError: null },
      });
      ringkas.terkirim += 1;
    } else if (keputusan.aksi === "ulang") {
      await db.outboxEvent.update({
        where: { id: row.id },
        data: {
          attempts: { increment: 1 },
          availableAt: new Date(now.getTime() + keputusan.backoffMenit * 60 * 1000),
          lastError: keputusan.catatan,
        },
      });
      ringkas.ulang += 1;
    } else if (keputusan.aksi === "dead") {
      await db.outboxEvent.update({
        where: { id: row.id },
        data: { status: "dead_letter", attempts: row.attempts, lastError: keputusan.catatan, processedAt: now },
      });
      ringkas.dead += 1;
    } else {
      ringkas.lewati += 1;
    }
  }
  return ringkas;
}
