"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { setPortalSession, clearPortalSession, akhirHp } from "@/lib/portal";
import { logAudit } from "@/lib/audit";

// Login portal jamaah (demo): kode booking + 4 digit akhir HP jamaah mana pun di booking.
export async function portalLogin(formData: FormData) {
  const kode = String(formData.get("kode") ?? "").trim().toUpperCase();
  const digit = String(formData.get("digit") ?? "").trim();

  if (!kode || !/^\d{4}$/.test(digit)) redirect("/portal?err=invalid");

  const booking = await db.booking.findFirst({
    where: { code: kode },
    include: { pilgrims: { include: { pilgrim: true } }, tenant: true },
  });
  if (!booking) redirect("/portal?err=invalid");

  const cocok = booking.pilgrims.some((bp) => akhirHp(bp.pilgrim.phone) === digit);
  if (!cocok) redirect("/portal?err=invalid");

  await setPortalSession(booking.id);
  await logAudit(db, {
    tenantId: booking.tenantId,
    actorName: `Jamaah (${booking.pilgrims[0]?.pilgrim.fullName ?? booking.code})`,
    actorRole: "JAMAAH",
    actionCode: "PORTAL_LOGIN",
    subjectType: "Booking",
    subjectId: booking.code,
    summary: `Login portal jamaah untuk booking ${booking.code} (verifikasi 4 digit HP berhasil)`,
    meta: { kode: booking.code },
  });

  redirect("/portal/dashboard");
}

export async function portalLogout() {
  await clearPortalSession();
  redirect("/portal");
}
