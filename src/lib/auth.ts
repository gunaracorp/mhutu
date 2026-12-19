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
};

// Permission per halaman/modul — deny by default
export const ROLE_PAGES: Record<Role, string[]> = {
  DIREKTUR: ["dashboard", "leads", "jamaah", "vault", "paket", "keberangkatan", "rooming", "scan", "booking", "keuangan", "komisi", "struktur", "laporan", "pajak", "analitik", "kepatuhan", "notifikasi", "audit", "pemasok", "kasus", "tanya", "proyeksi", "pengaturan", "inventaris", "survei", "sop", "ar-ap", "aset", "pengadaan", "hris", "crm", "perencanaan", "langganan"],
  FINANCE: ["dashboard", "booking", "keuangan", "komisi", "struktur", "laporan", "pajak", "analitik", "vault", "kepatuhan", "notifikasi", "audit", "proyeksi", "tanya", "kasus", "pengaturan", "ar-ap", "aset", "pengadaan", "hris", "perencanaan", "langganan"],
  SALES: ["dashboard", "leads", "jamaah", "paket", "keberangkatan", "booking", "notifikasi", "tanya", "survei", "crm"],
  OPERASIONAL: ["dashboard", "jamaah", "vault", "paket", "keberangkatan", "rooming", "scan", "booking", "notifikasi", "pemasok", "kasus", "tanya", "inventaris", "survei", "sop", "pengadaan", "hris"],
  KEPATUHAN: ["dashboard", "jamaah", "vault", "kepatuhan", "notifikasi", "audit", "kasus", "tanya", "sop"],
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
  };
}

export async function requireUser(page?: string): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/masuk");
  if (page && !canAccess(session.role, page)) redirect("/app?ditolak=" + encodeURIComponent(page));
  return session;
}
