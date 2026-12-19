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
  { key: "pengaturan", page: "pengaturan", href: "/app/pengaturan", label: "Pengaturan", icon: "pengaturan" },
  { key: "notifikasi", page: "notifikasi", href: "/app/notifikasi", label: "Notifikasi", icon: "bell" },
  { key: "audit", page: "audit", href: "/app/audit", label: "Audit & Outbox", icon: "audit" },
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
    <div className="min-h-screen bg-slate-100">
      {/* Banner demo */}
      <div className="bg-gold-500 px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-navy-950">
        Mode Demo — seluruh data adalah simulasi sintetis · bukan data jamaah sungguhan
      </div>

      <div className="flex min-h-[calc(100vh-28px)]">
        {/* Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-navy-950 lg:flex">
          <div className="flex items-center gap-2.5 px-4 py-5">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-500 text-navy-950">
                <Icon name="kaaba" className="h-4.5 w-4.5" />
              </span>
              <span className="text-base font-extrabold tracking-tight text-white">MHUTU</span>
            </Link>
          </div>
          <div className="mx-3 rounded-xl bg-white/5 px-3 py-2.5">
            <p className="truncate text-xs font-bold text-white">{user.tenantName}</p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-300">
              Tenant aktif · slug amanah-demo
            </p>
          </div>
          <SideNav items={items} />
          <div className="mt-auto border-t border-white/10 p-3">
            <div className="mb-3 rounded-xl bg-white/5 px-3 py-2.5">
              <p className="truncate text-xs font-bold text-white">{user.name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-200">
                {LABEL_ROLE[user.role]}
              </p>
            </div>
            <form action={keluar}>
              <button type="submit" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-navy-100 transition hover:bg-white/5 hover:text-white">
                <Icon name="keluar" className="h-4.5 w-4.5" />
                Keluar
              </button>
            </form>
          </div>
        </aside>

        {/* Konten */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar mobile */}
          <div className="border-b border-slate-200 bg-navy-950 lg:hidden">
            <div className="flex items-center justify-between px-4 py-3">
              <Link href="/" className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold-500 text-navy-950">
                  <Icon name="kaaba" className="h-4 w-4" />
                </span>
                <span className="font-extrabold tracking-tight text-white">MHUTU</span>
              </Link>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase text-gold-300">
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

          <footer className="border-t border-slate-200 px-4 py-4 text-center text-[11px] text-slate-400 sm:px-6">
            MHUTU Prototype Fase 2 · data sintetis · tidak menggantikan SISKOHAT/Siskopatuh/Nusuk · audit trail + jurnal double-entry aktif untuk setiap mutasi
          </footer>
        </div>
      </div>
    </div>
  );
}
