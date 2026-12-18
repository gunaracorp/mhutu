"use server";

// Aksi Scanner Bagasi (Batch 7, ADR-031) — pindai QR kamera atau input manual.
// Transisi kustodi tetap dijaga state machine append-only (BAG_TRANSITIONS_LIB).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { parseQrBagasi, BAG_TRANSITIONS_LIB, SCAN_KIND_FOR_STATUS } from "@/lib/manifest";

// HANYA async function boleh diekspor dari file "use server" — konstanta tetap lokal.
const TARGET_PINDAI = ["di_scan_masuk", "dimuat", "diserahterima"] as const;

export async function pindaiQrBagasi(formData: FormData) {
  const user = await requireUser("scan");
  const payload = String(formData.get("payload") ?? "");
  const target = String(formData.get("target") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;

  const hasil = parseQrBagasi(payload);
  if (!hasil || !TARGET_PINDAI.includes(target as (typeof TARGET_PINDAI)[number])) {
    redirect("/app/scan-bagasi?err=isi");
  }

  const tag = await db.bagTag.findFirst({
    where: { code: hasil.code, tenantId: user.tenantId },
    include: { departure: { select: { id: true, code: true } } },
  });
  if (!tag) redirect("/app/scan-bagasi?err=tidak_ditemukan");

  const allowed = BAG_TRANSITIONS_LIB[tag.status] ?? [];
  if (!allowed.includes(target)) {
    redirect(`/app/scan-bagasi?err=kustodi&from=${encodeURIComponent(tag.status)}`);
  }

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
      summary: `${tag.code}: ${tag.status} → ${target} via scanner${note ? ` (${note})` : ""}`,
      meta: { via: "scanner-kamera", sumber: payload.startsWith("mhutu-bag-v1|") ? "qr" : "manual" },
    });
  });
  revalidatePath("/app/scan-bagasi");
  redirect(`/app/scan-bagasi?ok=${encodeURIComponent(tag.code)}&to=${target}`);
}
