import Link from "next/link";
import { Icon } from "@/components/ui";

export const metadata = { title: "Portal Jamaah — MHUTU" };

// Layout portal jamaah — tampilan terang, terpisah dari aplikasi internal /app.
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="relative overflow-hidden bg-gradient-to-r from-zamrud-600 via-zamrud-500 to-zamrud-600 px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-pine-950">
        <span className="shimmer-sweep" aria-hidden="true" />
        Mode Demo — data sintetis · portal tidak menggantikan SISKOHAT/Siskopatuh/Nusuk
      </div>
      <header className="relative border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/portal" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-pine-800 to-pine-950 text-zamrud-400 ring-1 ring-zamrud-500/30">
              <Icon name="kaaba" className="h-4.5 w-4.5" />
            </span>
            <span>
              <span className="block text-base font-extrabold tracking-tight text-pine-950">Portal Jamaah</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">MHUTU · Travel Amanah Nusantara (Demo)</span>
            </span>
          </Link>
          <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-pine-900">Halaman utama →</Link>
        </div>
        <div className="zamrud-hairline absolute inset-x-0 bottom-0 opacity-70" aria-hidden="true" />
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      <footer className="border-t border-slate-200 px-4 py-4 text-center text-[11px] text-slate-400 sm:px-6">
        Portal Jamaah MHUTU · pembayaran hanya ke rekening resmi penyelenggara · hubungi pendamping Anda untuk bantuan
      </footer>
    </div>
  );
}
