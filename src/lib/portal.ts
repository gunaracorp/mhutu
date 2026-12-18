// Portal Jamaah (P18) — sesi publik ringan berbasis cookie.
// Autentikasi demo: kode booking + 4 digit akhir nomor HP salah satu jamaah pada booking.
// Produksi: OTP WhatsApp/SMS + rate limit + hash — lihat docs/DECISION_LOG.md ADR-013.
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const PORTAL_COOKIE = "mhutu_portal_session";
export const AGENT_COOKIE = "mhutu_agent_session";

export async function setPortalSession(bookingId: number) {
  const store = await cookies();
  store.set(PORTAL_COOKIE, String(bookingId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/portal",
    maxAge: 60 * 60 * 8, // 8 jam
  });
}

export async function clearPortalSession() {
  const store = await cookies();
  store.delete(PORTAL_COOKIE);
}

export type PortalBooking = Awaited<ReturnType<typeof getPortalBooking>>;

export async function getPortalBooking() {
  const store = await cookies();
  const raw = store.get(PORTAL_COOKIE)?.value;
  if (!raw) return null;
  const id = Number(raw);
  if (!Number.isInteger(id)) return null;
  const booking = await db.booking.findUnique({
    where: { id },
    include: {
      departure: { include: { package: true } },
      pilgrims: { include: { pilgrim: { include: { documents: true } } } },
      invoices: { include: { receipts: { include: { allocations: true } } } },
      tenant: true,
    },
  });
  if (!booking || !["pending_payment", "confirmed", "completed"].includes(booking.status)) return null;
  return booking;
}

// 4 digit akhir dari nomor HP (digit saja)
export function akhirHp(phone: string | null | undefined): string {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.slice(-4);
}
