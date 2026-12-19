import Link from "next/link";
import { Icon } from "@/components/ui";
import { masuk } from "./actions";

const AKUN = [
  {
    email: "direktur@demo.mhutu.id",
    nama: "Hj. Suryadi Wibowo",
    peran: "Direktur / Pemilik Travel",
    lihat: "Semua modul — KPI bisnis, keuangan, kesiapan, kepatuhan, audit",
    warna: "bg-navy-900",
  },
  {
    email: "finance@demo.mhutu.id",
    nama: "Rina Marlina",
    peran: "Finance Manager",
    lihat: "Invoice, bukti pembayaran, rekonsiliasi, kepatuhan finansial",
    warna: "bg-emerald-700",
  },
  {
    email: "sales@demo.mhutu.id",
    nama: "Bayu Prasetyo",
    peran: "Sales / CRM",
    lihat: "Pipeline lead, jamaah, paket, keberangkatan, booking — tanpa angka keuangan",
    warna: "bg-gold-600",
  },
  {
    email: "ops@demo.mhutu.id",
    nama: "Ahmad Fauzi",
    peran: "Operasional",
    lihat: "Jamaah & dokumen, paket, keberangkatan, readiness, booking",
    warna: "bg-sky-700",
  },
  {
    email: "compliance@demo.mhutu.id",
    nama: "Dra. Halimah Zahra",
    peran: "Kepatuhan",
    lihat: "Registry izin, checklist kepatuhan, dokumen jamaah, audit trail",
    warna: "bg-violet-700",
  },
];

export const metadata = { title: "Masuk — Demo Back Office" };

export default async function MasukPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  return (
    <div className="hero-pattern relative min-h-screen overflow-hidden">
      <div className="grid-lines absolute inset-0" aria-hidden="true" />
      <div
        className="pattern-arabesque absolute inset-0 opacity-[0.06] [mask-image:radial-gradient(75%_70%_at_50%_45%,black,transparent)]"
        aria-hidden="true"
      />
      <div className="aurora drift left-[-120px] top-[12%] h-72 w-72 bg-gold-500/20" aria-hidden="true" />
      <div className="aurora drift right-[-100px] bottom-[-60px] h-80 w-80 bg-emerald-500/10 [animation-delay:2.4s]" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-8 sm:px-6">
        <Link href="/" className="rise flex items-center gap-2.5 self-start">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-gold-300 via-gold-500 to-gold-700 text-navy-950 shadow-[0_0_24px_rgba(212,175,55,0.35)] ring-1 ring-gold-300/60">
            <Icon name="kaaba" className="h-5 w-5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-white">
            MHUTU<span className="text-gold-400">.</span>
          </span>
        </Link>

        <div className="flex flex-1 items-center">
          <div className="mx-auto w-full max-w-3xl py-8">
            <div className="rise rise-d1 text-center">
              <p className="kicker-dark">Demo Back Office</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Masuk ke Back Office Demo
              </h1>
              <div className="gold-hairline mx-auto mt-3 w-24" aria-hidden="true" />
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-navy-100">
                Demo mode tanpa kata sandi: pilih salah satu peran untuk melihat bagaimana
                <b className="text-white"> least privilege</b> bekerja — setiap peran hanya melihat
                menu dan data sesuai tugasnya. Seluruh akun dan data adalah simulasi.
              </p>
              {err ? (
                <p className="mx-auto mt-4 max-w-xl rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-100">
                  Akun tidak ditemukan. Gunakan salah satu akun demo di bawah.
                </p>
              ) : null}
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {AKUN.map((a, i) => (
                <form key={a.email} action={masuk} className={`rise rise-d${Math.min(i + 2, 5)}`}>
                  <input type="hidden" name="email" value={a.email} />
                  <button
                    type="submit"
                    className={`card w-full p-4 text-left transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_44px_-18px_rgba(212,175,55,0.45)] hover:ring-1 hover:ring-gold-400/50 ${i === 0 ? "sm:col-span-2" : ""}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-md ring-1 ring-white/25 ${a.warna}`}
                      >
                        {a.nama.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-navy-950">{a.nama}</p>
                        <p className="truncate text-xs text-slate-500">{a.email}</p>
                      </div>
                      <span className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                      </span>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gold-700">
                        <span className="h-1 w-1 rounded-full bg-gold-500" aria-hidden="true" />
                        {a.peran}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">{a.lihat}</p>
                    </div>
                  </button>
                </form>
              ))}
            </div>

            <p className="rise rise-d5 mx-auto mt-8 max-w-2xl text-center text-[11px] leading-relaxed text-navy-200">
              Catatan produksi: pada lingkungan nyata, masuk memakai kredensial + MFA untuk peran
              berprivilege, rate limiting, rotasi sesi, dan audit akses — sesuai Developer Pack.
              Demo ini sengaja menyederhanakan autentikasi untuk mempercepat peninjauan alur kerja.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
