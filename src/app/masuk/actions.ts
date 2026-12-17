"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { SESSION_COOKIE } from "@/lib/auth";

export async function masuk(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email }, include: { tenant: true } });
  if (!user) redirect("/masuk?err=user");

  const store = await cookies();
  store.set(SESSION_COOKIE, String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  await logAudit(db, {
    tenantId: user.tenantId,
    actorName: user.name,
    actorRole: user.role,
    actionCode: "DEMO_LOGIN",
    subjectType: "Session",
    summary: `Masuk demo mode sebagai ${user.role}`,
  });

  redirect("/app");
}

export async function keluar() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/masuk");
}
