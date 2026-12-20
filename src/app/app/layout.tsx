import { requireUser, ROLE_PAGES, type Role } from "@/lib/auth";
import { db } from "@/lib/db";
import { keluar } from "@/app/masuk/actions";
import { SideNav, type NavItem } from "@/components/side-nav";
import { Icon } from "@/components/ui";
import Link from "next/link";

const SEMUA_NAV: (NavItem & { page: string })[] = [
  { key: "dashboard", page: "dashboard", href: "/app", label: "Dashboard", icon: "dashboard" },
  { key: "leads", page: "leads", href: "/app/leads", label: "CRM — Pipeline", icon: "leads" },
  { key: "crm", page: "crm", href: "/app/crm", label: "CRM — Aktivitas & 360", icon: "leads" },
  { key: "jamaah", page: "jamaah", href: "/app/jamaah", label: "Jamaah", icon: "jamaah" },
  { key: "paket", page: "paket", href: "/app/paket", label: "Paket", icon: "paket" },
  { key: "keberangkatan", page: "keberangkatan", href: "/app/keberangkatan", label: "Keberangkatan", icon: "kalender" },
  { key: "rooming", page: "rooming", href: "/app/rooming", label: "Rooming & Bus", icon: "jamaah" },
  { key: "scan", page: "scan", href: "/app/scan-bagasi", label: "Scanner Bagasi", icon: "paket" },
  { key: "booking", page: "booking", href: "/app/booking", label: "Booking", icon: "booking" },
  { key: "keuangan", page: "keuangan", href: "/app/keuangan", label: "Keuangan", icon: "uang" },
  { key: "ar-ap", page: "ar-ap", href: "/app/ar-ap", label: "AR / AP & Aging", icon: "uang" },
  { key: "aset", page: "aset", href: "/app/aset", label: "Aset & Penyusutan", icon: "inventaris" },
  { key: "komisi", page: "komisi", href: "/app/komisi", label: "Komisi Agen", icon: "komisi" },
  { key: "struktur", page: "struktur", href: "/app/komisi/struktur", label: "Struktur Komisi", icon: "komisi" },
  { key: "laporan", page: "laporan", href: "/app/laporan", label: "Laporan", icon: "chart" },
  { key: "pajak", page: "pajak", href: "/app/pajak", label: "Pajak (PPh 23)", icon: "pajak" },
  { key: "analitik", page: "analitik", href: "/app/analitik", label: "Analitik", icon: "analitik" },
  { key: "kepatuhan", page: "kepatuhan", href: "/app/kepatuhan", label: "Kepatuhan", icon: "perisai" },
  { key: "pemasok", page: "pemasok", href: "/app/pemasok", label: "Pemasok (SLA)", icon: "paket" },
  { key: "pengadaan", page: "pengadaan", href: "/app/pengadaan", label: "Pengadaan (3-Way Match)", icon: "paket" },
  { key: "kasus", page: "kasus", href: "/app/kasus", label: "Kasus & Bukti", icon: "bell" },
  { key: "proyeksi", page: "proyeksi", href: "/app/proyeksi", label: "Proyeksi Kas 13M", icon: "chart" },
  { key: "perencanaan", page: "perencanaan", href: "/app/perencanaan", label: "Perencanaan Tahunan", icon: "chart" },
  { key: "tanya", page: "tanya", href: "/app/tanya", label: "Tanya Data", icon: "analitik" },
  { key: "inventaris", page: "inventaris", href: "/app/inventaris", label: "Inventaris & Gudang", icon: "inventaris" },
  { key: "hris", page: "hris", href: "/app/hris", label: "HRIS (F020–F022)", icon: "jamaah" },
  { key: "survei", page: "survei", href: "/app/survei", label: "Survei Kepuasan", icon: "survei" },
  { key: "sop", page: "sop", href: "/app/sop", label: "SOP Berversi", icon: "sop" },
  { key: "langganan", page: "langganan", href: "/app/langganan", label: "Langganan & Kuota", icon: "langganan" },
  { key: "pengaturan", page: "pengaturan", href: "/app/pengaturan", label: "Pengaturan", icon: "pengaturan" },
  { key: "notifikasi", page: "notifikasi", href: "/app/notifikasi", label: "Notifikasi", icon: "bell" },
  { key: "audit", page: "audit", href: "/app/audit", label: "Audit & Outbox", icon: "audit" },
  { key: "keamanan", page: "keamanan", href: "/app/keamanan", label: "Keamanan Akun (MFA)", icon: "perisai" },
];

const LABEL_ROLE: Record<Role, string> = {
  DIREKTUR: "Direktur",
  FINANCE: "Finance",
  SALES: "Sales / CRM",
  OPERASIONAL: "Operasional",
  KEPATUHAN: "Kepatuhan",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const unread = await db.notification.count({
    where: { tenantId: user.tenantId, readAt: null, OR: [{ role: null }, { role: user.role }] },
  });
  const items = SEMUA_NAV.filter((n) => (ROLE_PAGES[user.role] ?? []).includes(n.page)).map((n) =>
    n.key === "notifikasi" && unread > 0 ? { ...n, label: `${n.label} (${unread})` } : n
  );

  return (
    <div className="min-h-screen">
      {/* Cahaya emas lembut di puncak kanvas */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-64 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(0,152,75,0.07),transparent_70%)]"
        aria-hidden="true"
      />

      {/* Banner demo — emas berkilau */}
      <div className="relative overflow-hidden bg-gradient-to-r from-zamrud-600 via-zamrud-500 to-zamrud-600 px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-pine-950">
        <span className="shimmer-sweep" aria-hidden="true" />
        Mode Demo — seluruh data adalah simulasi sintetis · bukan data jamaah sungguhan
      </div>

      <div className="relative flex min-h-[calc(100vh-28px)]">
        {/* Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-white/[0.06] bg-gradient-to-b from-pine-950 via-[#07251a] to-[#061B12] lg:flex">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(70%_100%_at_50%_0%,rgba(0,152,75,0.12),transparent_70%)]"
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-2.5 px-4 pb-4 pt-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-zamrud-300 via-zamrud-500 to-zamrud-700 text-pine-950 shadow-[0_0_24px_rgba(0,152,75,0.35)] ring-1 ring-zamrud-300/60">
                <Icon name="kaaba" className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-base font-extrabold tracking-tight text-white">
                  MHUTU<span className="text-zamrud-400">.</span>
                </span>
                <span className="block text-[9px] font-bold uppercase tracking-[0.22em] text-zamrud-400/90">
                  Haji &amp; Umrah Terpadu
                </span>
              </span>
            </Link>
          </div>
          <div className="relative mx-3 rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10">
            <p className="truncate text-xs font-bold text-white">{user.tenantName}</p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-zamrud-300">
              Tenant aktif · slug amanah-demo
            </p>
          </div>
          <SideNav items={items} />
          <div className="relative mt-auto border-t border-white/10 p-3">
            <div className="mb-3 rounded-xl bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/10">
              <p className="truncate text-xs font-bold text-white">{user.name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-zamrud-300/90">
                {LABEL_ROLE[user.role]}
              </p>
            </div>
            <form action={keluar}>
              <button type="submit" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-pine-100 transition hover:bg-white/5 hover:text-white">
                <Icon name="keluar" className="h-4.5 w-4.5" />
                Keluar
              </button>
            </form>
          </div>
        </aside>

        {/* Konten */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          {/* Topbar mobile */}
          <div className="border-b border-white/[0.06] bg-gradient-to-b from-pine-950 to-[#07251a] lg:hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-zamrud-300 via-zamrud-500 to-zamrud-700 text-pine-950 ring-1 ring-zamrud-300/60">
                  <Icon name="kaaba" className="h-4 w-4" />
                </span>
                <span className="font-extrabold tracking-tight text-white">MHUTU</span>
              </Link>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase text-zamrud-300">
                  {LABEL_ROLE[user.role]}
                </span>
                <form action={keluar}>
                  <button type="submit" className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white">
                    Keluar
                  </button>
                </form>
              </div>
            </div>
            <SideNav items={items} />
          </div>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>

          <footer className="px-4 py-4 text-center text-[11px] text-slate-400 sm:px-6">
            <div className="zamrud-hairline mx-auto mb-4 max-w-3xl opacity-60" aria-hidden="true" />
            MHUTU Prototype Fase 2 · data sintetis · tidak menggantikan SISKOHAT/Siskopatuh/Nusuk · audit trail + jurnal double-entry aktif untuk setiap mutasi
          </footer>
        </div>
      </div>
    </div>
  );
}
