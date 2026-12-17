// MHUTU — Scaffold i18n (P22/P19 prep): ID dulu, EN/AR menunggu scope dibuka.
// Struktur dirancang RTL-safe: nilai bahasa Arab disimpan utuh, arah teks ditentukan
// per locale (dir) ketika UI i18n diaktifkan pada fase berikutnya.
export type Locale = "id" | "en" | "ar";

export const LOCALE_DIR: Record<Locale, "ltr" | "rtl"> = { id: "ltr", en: "ltr", ar: "rtl" };

type Dict = Record<string, string>;

const id: Dict = {
  dashboard: "Dashboard",
  leads: "CRM — Leads",
  jamaah: "Jamaah",
  vault: "Brankas Dokumen",
  paket: "Paket",
  keberangkatan: "Keberangkatan",
  booking: "Booking",
  keuangan: "Keuangan",
  laporan: "Laporan",
  kepatuhan: "Kepatuhan",
  notifikasi: "Notifikasi",
  audit: "Audit & Outbox",
  keluar: "Keluar",
};

const en: Dict = {
  dashboard: "Dashboard",
  leads: "CRM — Leads",
  jamaah: "Pilgrims",
  vault: "Document Vault",
  paket: "Packages",
  keberangkatan: "Departures",
  booking: "Bookings",
  keuangan: "Finance",
  laporan: "Reports",
  kepatuhan: "Compliance",
  notifikasi: "Notifications",
  audit: "Audit & Outbox",
  keluar: "Sign out",
};

const ar: Dict = {
  dashboard: "لوحة التحكم",
  leads: "العملاء المحتملون",
  jamaah: "الحجاج",
  vault: "خزانة المستندات",
  paket: "الباقات",
  keberangkatan: "المغادرات",
  booking: "الحجوزات",
  keuangan: "المالية",
  laporan: "التقارير",
  kepatuhan: "الامتثال",
  notifikasi: "الإشعارات",
  audit: "التدقيق",
  keluar: "خروج",
};

const DICTS: Record<Locale, Dict> = { id, en, ar };

export function t(locale: Locale, key: string): string {
  return DICTS[locale]?.[key] ?? DICTS.id[key] ?? key;
}
