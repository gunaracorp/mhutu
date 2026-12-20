import Link from "next/link";
import { label, tone } from "@/lib/state";
import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  desc,
  action,
}: {
  title: ReactNode;
  desc?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="flex items-center gap-2.5 text-sm font-bold text-pine-900">
          <span className="h-3.5 w-0.5 shrink-0 rounded-full bg-gradient-to-b from-zamrud-400 to-zamrud-600" aria-hidden="true" />
          {title}
        </h2>
        {desc ? <p className="mt-0.5 text-xs text-slate-500">{desc}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Badge({ children, s }: { children?: ReactNode; s?: string | null }) {
  const cls = s ? tone(s) : "bg-slate-100 text-slate-700 ring-slate-200";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}>
      {children ?? label(s)}
    </span>
  );
}

export function StatusBadge({ s }: { s: string | null | undefined }) {
  return <Badge s={s} />;
}

export function KpiCard({
  label: kpiLabel,
  value,
  sub,
  icon,
  accent = "navy",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  accent?: "navy" | "emerald" | "gold" | "rose";
}) {
  const accents: Record<string, { tile: string; glow: string }> = {
    navy: {
      tile: "bg-gradient-to-br from-pine-700 to-pine-950 text-zamrud-300 ring-1 ring-white/15",
      glow: "shadow-[0_8px_20px_-8px_rgba(6,32,21,0.55)]",
    },
    emerald: {
      tile: "bg-gradient-to-br from-emerald-500 to-emerald-800 text-white ring-1 ring-white/20",
      glow: "shadow-[0_8px_20px_-8px_rgba(5,150,105,0.45)]",
    },
    gold: {
      tile: "bg-gradient-to-br from-zamrud-300 to-zamrud-600 text-pine-950 ring-1 ring-white/40",
      glow: "shadow-[0_8px_20px_-8px_rgba(0,152,75,0.5)]",
    },
    rose: {
      tile: "bg-gradient-to-br from-rose-500 to-rose-800 text-white ring-1 ring-white/20",
      glow: "shadow-[0_8px_20px_-8px_rgba(225,29,72,0.45)]",
    },
  };
  const a = accents[accent];
  return (
    <div className="card group flex items-start gap-4 p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_44px_-22px_rgba(6,32,21,0.4)]">
      {icon ? (
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105 ${a.tile} ${a.glow}`}
        >
          {icon}
        </div>
      ) : null}
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
          <span className="h-1 w-1 shrink-0 rounded-full bg-zamrud-500" aria-hidden="true" />
          {kpiLabel}
        </p>
        <p className="kpi-value mt-1 truncate">{value}</p>
        {sub ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{sub}</p> : null}
      </div>
    </div>
  );
}

export function ProgressBar({ value, max, tone: t = "bg-emerald-500" }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-pine-100/80 shadow-[inset_0_1px_2px_rgba(6,32,21,0.1)]">
      <div className={`h-full rounded-full ${t}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-zamrud-100 to-zamrud-50 text-zamrud-700 ring-1 ring-zamrud-200">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8" />
          <path d="M3 8l1.6-3.2A2 2 0 0 1 6.4 4h11.2a2 2 0 0 1 1.8 1.2L21 8" />
          <path d="M12 12v4" />
        </svg>
      </div>
      <p className="mt-3 text-sm font-semibold text-slate-700">{title}</p>
      {desc ? <p className="mt-1 max-w-sm text-xs text-slate-500">{desc}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Alert({ kind = "info", children }: { kind?: "info" | "error" | "success" | "warning"; children: ReactNode }) {
  const map = {
    info: "border-pine-200 bg-pine-50 text-pine-800",
    error: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
  } as const;
  return <div className={`rounded-xl border px-4 py-3 text-sm shadow-sm ${map[kind]}`}>{children}</div>;
}

export function PageHeader({
  title,
  desc,
  action,
}: {
  title: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rise mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-extrabold tracking-tight text-pine-950">{title}</h1>
        <div className="zamrud-hairline mt-2.5 w-24" aria-hidden="true" />
        {desc ? <p className="mt-2 text-sm text-slate-500">{desc}</p> : null}
      </div>
      {action ? <div className="flex gap-2">{action}</div> : null}
    </div>
  );
}

export function LinkButton({ href, children, variant = "ghost" }: { href: string; children: ReactNode; variant?: "primary" | "ghost" | "emerald" | "gold" }) {
  const map = {
    primary: "btn-primary",
    ghost: "btn-ghost",
    emerald: "btn-emerald",
    gold: "btn-zamrud",
  } as const;
  return (
    <Link href={href} className={`${map[variant]} btn-sm`}>
      {children}
    </Link>
  );
}

// Ikon garis sederhana (stroke) — tidak memuat library eksternal
export function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>
    ),
    leads: (
      <>
        <path d="M3 17l4-4 3 2 5-6 6 6" />
        <path d="M3 21h18" />
      </>
    ),
    jamaah: (
      <>
        <circle cx="9" cy="8" r="3.2" />
        <path d="M3.5 20c.8-3 3-4.5 5.5-4.5s4.7 1.5 5.5 4.5" />
        <circle cx="17" cy="9" r="2.4" />
        <path d="M15.5 15.6c2.2.3 4 1.6 4.9 4" />
      </>
    ),
    paket: (
      <>
        <path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8" />
        <path d="M3 8l1.6-3.2A2 2 0 0 1 6.4 4h11.2a2 2 0 0 1 1.8 1.2L21 8" />
        <path d="M12 4v4" />
      </>
    ),
    kalender: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </>
    ),
    booking: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M3 10h18" />
        <path d="M9 15l2 2 4-4" />
      </>
    ),
    uang: (
      <>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6 9.5v5M18 9.5v5" />
      </>
    ),
    komisi: (
      <>
        <circle cx="9" cy="9" r="5.5" />
        <path d="M9 6.6v4.8M6.8 9h4.4" />
        <circle cx="15.5" cy="15.5" r="5.5" />
        <path d="M15.5 13.1v4.8M13.3 15.5h4.4" />
      </>
    ),
    kembali: (
      <>
        <path d="M3 12h13" />
        <path d="M9 5.5 2.5 12l6.5 6.5" />
        <path d="M21 4v16" />
      </>
    ),
    brankas: (
      <>
        <rect x="3.5" y="4" width="17" height="16" rx="2" />
        <circle cx="11" cy="12" r="3.2" />
        <path d="M11 8.8V6.5M11 17.5v-2.3M14.2 12h2.6" />
        <path d="M17.5 20v2M6.5 20v2" />
      </>
    ),
    chart: (
      <>
        <path d="M4.5 20v-9M11 20V4.5M17.5 20v-6" />
        <path d="M2.5 20.5h19" />
      </>
    ),
    bell: (
      <>
        <path d="M6 9.5a6 6 0 1 1 12 0c0 3.6 1.4 5 2 5.7H4c.6-.7 2-2.1 2-5.7z" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </>
    ),
    perisai: (
      <>
        <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
        <path d="M9 12l2 2 4-4" />
      </>
    ),
    audit: (
      <>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M9 12h6M9 16h6M9 8h3" />
      </>
    ),
    keluar: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="M16 17l5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),
    jam: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 3" />
      </>
    ),
    bahaya: (
      <>
        <path d="M12 4l9 16H3z" />
        <path d="M12 10v4M12 17h.01" />
      </>
    ),
    cek: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </>
    ),
    kaaba: (
      <>
        <rect x="5" y="4" width="14" height="16" rx="1" />
        <path d="M5 9h14" />
        <path d="M9 9v11M15 9v11" />
      </>
    ),
    wa: (
      <>
        <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.7-1.2A9 9 0 1 0 12 3z" />
        <path d="M8.8 9.5c.3 2.5 3.2 5.4 5.7 5.7l1.3-1.3-1.8-1.2-1 .7c-.9-.4-1.9-1.4-2.3-2.3l.7-1-1.2-1.8z" />
      </>
    ),
    pajak: (
      <>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5" />
        <path d="M9 13h6M9 16.5h4" />
      </>
    ),
    analitik: (
      <>
        <path d="M3.5 17l5-5 3.5 3 6-7" />
        <path d="M14 8h4v4" />
        <path d="M3 21h18" />
      </>
    ),
    portal: (
      <>
        <rect x="4" y="10" width="16" height="10" rx="2" />
        <path d="M8 10V7a4 4 0 1 1 8 0v3" />
        <circle cx="12" cy="15" r="1.6" />
      </>
    ),
    inventaris: (
      <>
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="3" width="8" height="8" rx="1.5" />
        <rect x="3" y="13" width="8" height="8" rx="1.5" />
        <rect x="13" y="13" width="8" height="8" rx="1.5" />
      </>
    ),
    survei: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 9 9 0 0 1-3.8-.8L3 21l1.9-4.4a8.3 8.3 0 0 1-1.4-4.6A8.4 8.4 0 0 1 12 3.7a8.4 8.4 0 0 1 9 7.8z" />
        <path d="M8.5 11.5h7M8.5 14.5h4" />
      </>
    ),
    pengaturan: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
      </>
    ),
    sop: (
      <>
        <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </>
    ),
    langganan: (
      <>
        <path d="M4 17l1.5-8 3.5 3L12 6l3 6 3.5-3L20 17z" />
        <path d="M4 17h16" />
        <path d="M5 20h14" />
      </>
    ),
  };
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? paths.dashboard}
    </svg>
  );
}
