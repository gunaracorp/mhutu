"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui";
import type { ReactNode } from "react";

export type NavItem = { key: string; href: string; label: string; icon: string };

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col lg:overflow-visible lg:px-3 lg:py-4">
      {items.map((it) => {
        const active = pathname === it.href || (it.href !== "/app" && pathname.startsWith(it.href));
        return (
          <Link
            key={it.key}
            href={it.href}
            className={`relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              active
                ? "bg-white/[0.08] text-white ring-1 ring-white/10"
                : "text-navy-200 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            {active ? (
              <span
                className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gold-400 shadow-[0_0_10px_rgba(212,175,55,0.9)]"
                aria-hidden="true"
              />
            ) : null}
            <Icon name={it.icon} className={`h-4.5 w-4.5 ${active ? "text-gold-400" : "text-navy-300"}`} />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileTopNav({ children }: { children?: ReactNode }) {
  return <div className="lg:hidden">{children}</div>;
}
