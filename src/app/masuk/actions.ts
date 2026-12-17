"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { SESSION_COOKIE } from "@/lib/auth";

// Batch 4.5 — rate limit login sederhana (in-memory sliding window).
// Demo: membatasi percobaan beruntun per email. Produksi: rate limit terdistribusi
// + MFA untuk peran berprivileged (blueprint §10) — dicatat di docs/security.
const UPAYA = new Map<string, number[]>();
const BATAS = 8; // percobaan
const JENDELA_MS = 5 * 60 * 1000; // 5 menit

function cekRateLimit(kunci: string): boolean {
  const now = Date.now();
  const daftar = (UPAYA.get(kunci) ?? []).filter((t) => now - t < JENDELA_MS);
  if (daftar.length >= BATAS) return false;
  daftar.push(now);
  UPAYA.set(kunci, daftar);
  return true;
}

export async function masuk(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!cekRateLimit(email)) redirect("/masuk?err=rate");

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
