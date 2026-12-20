import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";

export const SESSION_COOKIE = "mhutu_demo_session";

export type Role = "DIREKTUR" | "FINANCE" | "SALES" | "OPERASIONAL" | "KEPATUHAN";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  tenantId: number;
  tenantName: string;
  mustChangePassword: boolean;
};

// Permission per halaman/modul — deny by default
// Batch 11 (ADR-047): "keamanan" tersedia SEMUA peran (ganti sandi = hak setiap
// pengguna); MFA TOTP sendiri hanya untuk DIREKTUR/FINANCE (guard di server action).
export const ROLE_PAGES: Record<Role, string[]> = {
  DIREKTUR: ["dashboard", "leads", "jamaah", "vault", "paket", "keberangkatan", "rooming", "scan", "booking", "keuangan", "komisi", "struktur", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit", "pemasok", "kasus", "tanya", "proyeksi", "pengaturan", "inventaris", "survei", "sop", "ar-ap", "aset", "pengadaan", "hris", "crm", "perencanaan", "langganan", "keamanan"],
  FINANCE: ["dashboard", "booking", "keuangan", "komisi", "struktur", "laporan", "pajak", "analitik", "vault", "kepatuhan", "notifikasi", "audit", "proyeksi", "tanya", "kasus", "pengaturan", "ar-ap", "aset", "pengadaan", "hris", "perencanaan", "langganan", "keamanan"],
  SALES: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "notifikasi", "tanya", "survei", "crm", "keamanan"],
  OPERASIONAL: ["dashboard", "jamaah", "vault", "paket", "keberangkatan", "rooming", "scan", "booking", "notifikasi", "pemasok", "kasus", "tanya", "inventaris", "survei", "sop", "pengadaan", "hris", "keamanan"],
  KEPATUHAN: ["dashboard", "jamaah", "vault", "kepatuhan", "notifikasi", "audit", "kasus", "tanya", "sop", "keamanan"],
};

export function canSeeMoney(role: Role): boolean {
  return role === "DIREKTUR" || role === "FINANCE";
}

export function canAccess(role: Role, page: string): boolean {
  return (ROLE_PAGES[role] ?? []).includes(page);
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const id = Number(raw);
  if (!Number.isInteger(id)) return null;
  const user = await db.user.findUnique({
    where: { id },
    include: { tenant: true },
  });
  if (!user || user.tenant.status === "suspended") return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
    tenantId: user.tenantId,
    tenantName: user.tenant.name,
    mustChangePassword: user.mustChangePassword,
  };
}

export async function requireUser(page?: string): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/masuk");
  if (page && !canAccess(session.role, page)) redirect("/app?ditolak=" + encodeURIComponent(page));
  // P23 (Batch 11) — sandi yang ditandai wajib ganti memblokir SEMUA halaman
  // kecuali pusat keamanan (di mana satu-satunya jalan keluarnya mengganti sandi).
  if (session.mustChangePassword && page !== "keamanan") {
    redirect("/app/keamanan?wajib=1");
  }
  return session;
}
