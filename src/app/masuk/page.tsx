import Link from "next/link";
import { Icon } from "@/components/ui";
import { masuk } from "./actions";

// Batch 11 (ADR-047/P23) — login produksi-shaped: kata sandi wajib, MFA TOTP
// untuk peran berprivileged yang mengaktifkannya. Akun demo diberi sandi sintetis
// yang ditampilkan TERBUKA di sini (data demo, tanpa data jamaah sungguhan) agar
// peninjau dapat mencoba jalur autentikasi nyata tanpa menghalangi peninjauan.
const AKUN = [
  {
    email: "direktur@demo.mhutu.id",
    nama: "Hj. Suryadi Wibowo",
    peran: "Direktur / Pemilik Travel",
    sandi: "Direktur#2026",
    lihat: "Semua modul — KPI bisnis, keuangan, kesiapan, kepatuhan, audit",
    warna: "bg-pine-900",
  },
  {
    email: "finance@demo.mhutu.id",
    nama: "Rina Marlina",
    peran: "Finance Manager",
    sandi: "Finance#2026",
    lihat: "Invoice, bukti pembayaran, rekonsiliasi, kepatuhan finansial",
    warna: "bg-emerald-700",
  },
  {
    email: "sales@demo.mhutu.id",
    nama: "Bayu Prasetyo",
    peran: "Sales / CRM",
    sandi: "Sales#2026",
    lihat: "Pipeline lead, jamaah, paket, keberangkatan, booking — tanpa angka keuangan",
    warna: "bg-zamrud-600",
  },
  {
    email: "ops@demo.mhutu.id",
    nama: "Ahmad Fauzi",
    peran: "Operasional",
    sandi: "Operasional#2026",
    lihat: "Jamaah & dokumen, paket, keberangkatan, readiness, booking",
    warna: "bg-sky-700",
  },
  {
    email: "compliance@demo.mhutu.id",
    nama: "Dra. Halimah Zahra",
    peran: "Kepatuhan",
    sandi: "Kepatuhan#2026",
    lihat: "Registry izin, checklist kepatuhan, dokumen jamaah, audit trail",
    warna: "bg-violet-700",
  },
];

export const metadata = { title: "Masuk — Demo Back Office" };

const PESAN_ERR: Record<string, string> = {
  kredensial: "Email atau kata sandi salah.",
  mfa: "Kode MFA tidak valid atau sudah dipakai. Gunakan kode terbaru atau kode cadangan.",
  mfa_perlu: "Akun ini mengaktifkan MFA — masukkan kode 6 digit dari aplikasi autentikator.",
  mfa_rate: "Terlalu banyak percobaan MFA. Tunggu beberapa menit, lalu coba lagi.",
  mfa_tidak_aktif: "Akun ini belum mengaktifkan MFA — kosongkan kolom kode MFA.",
  rate: "Terlalu banyak percobaan masuk. Tunggu 5 menit, lalu coba lagi.",
};

export default async function MasukPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; email?: string }>;
}) {
  const { err, email } = await searchParams;
  return (
    <div className="hero-pattern relative min-h-screen overflow-hidden">
      <div className="grid-lines absolute inset-0" aria-hidden="true" />
      <div
        className="pattern-arabesque absolute inset-0 opacity-[0.06] [mask-image:radial-gradient(75%_70%_at_50%_45%,black,transparent)]"
        aria-hidden="true"
      />
      <div className="aurora drift left-[-120px] top-[12%] h-72 w-72 bg-zamrud-500/20" aria-hidden="true" />
      <div className="aurora drift right-[-100px] bottom-[-60px] h-80 w-80 bg-emerald-500/10 [animation-delay:2.4s]" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-8 sm:px-6">
        <Link href="/" className="rise flex items-center gap-2.5 self-start">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-zamrud-300 via-zamrud-500 to-zamrud-700 text-pine-950 shadow-[0_0_24px_rgba(0,152,75,0.35)] ring-1 ring-zamrud-300/60">
            <Icon name="kaaba" className="h-5 w-5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-white">
            MHUTU<span className="text-zamrud-400">.</span>
          </span>
        </Link>

        <div className="flex flex-1 items-center">
          <div className="mx-auto w-full max-w-3xl py-8">
            <div className="rise rise-d1 text-center">
              <p className="kicker-dark">Demo Back Office</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Masuk ke Back Office Demo
              </h1>
              <div className="zamrud-hairline mx-auto mt-3 w-24" aria-hidden="true" />
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-pine-100">
                Autentikasi produksi-shaped: <b className="text-white">kata sandi scrypt</b> +{" "}
                <b className="text-white">MFA TOTP</b> untuk peran berprivileged yang mengaktifkannya
                (aktifkan lewat menu <b className="text-white">Keamanan</b>). Setiap peran hanya melihat
                menu dan data sesuai tugasnya — <b className="text-white">least privilege</b>. Seluruh
                akun dan data adalah simulasi.
              </p>
              {err && PESAN_ERR[err] ? (
                <p className="mx-auto mt-4 max-w-xl rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-100">
                  {PESAN_ERR[err]}
                </p>
              ) : err ? (
                <p className="mx-auto mt-4 max-w-xl rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-100">
                  Akun tidak ditemukan. Gunakan salah satu akun demo di bawah.
                </p>
              ) : null}
            </div>

            {err === "mfa_perlu" && email ? (
              <form action={masuk} className="rise rise-d2 card mx-auto mt-6 w-full max-w-md p-5">
                <input type="hidden" name="email" value={email} />
                <p className="text-sm font-bold text-pine-950">Kode MFA untuk {email}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Buka aplikasi autentikator (Google Authenticator, Aegis, dst.) dan masukkan kode 6 digit.
                </p>
                <input
                  name="kodeMfa"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456 atau XXXX-XXXX"
                  className="mt-3 w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm tracking-widest outline-none focus:ring-2 focus:ring-zamrud-500/60"
                />
                <button
                  type="submit"
                  className="mt-3 w-full rounded-xl bg-gradient-to-br from-zamrud-400 via-zamrud-500 to-zamrud-700 px-4 py-2.5 text-sm font-extrabold text-pine-950 shadow-md transition hover:brightness-110"
                >
                  Verifikasi &amp; Masuk
                </button>
              </form>
            ) : null}

            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {AKUN.map((a, i) => (
                <form key={a.email} action={masuk} className={`rise rise-d${Math.min(i + 2, 5)}`}>
                  <input type="hidden" name="email" value={a.email} />
                  <input type="hidden" name="password" value={a.sandi} />
                  <button
                    type="submit"
                    className={`card w-full p-4 text-left transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_44px_-18px_rgba(0,152,75,0.45)] hover:ring-1 hover:ring-zamrud-400/50 ${i === 0 ? "sm:col-span-2" : ""}`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-md ring-1 ring-white/25 ${a.warna}`}
                      >
                        {a.nama.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-pine-950">{a.nama}</p>
                        <p className="truncate text-xs text-slate-500">{a.email}</p>
                      </div>
                      <span className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                      </span>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-zamrud-700">
                        <span className="h-1 w-1 rounded-full bg-zamrud-500" aria-hidden="true" />
                        {a.peran}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">{a.lihat}</p>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Sandi demo: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{a.sandi}</code>
                      </p>
                    </div>
                  </button>
                </form>
              ))}
            </div>

            <p className="rise rise-d5 mx-auto mt-8 max-w-2xl text-center text-[11px] leading-relaxed text-pine-200">
              Catatan produksi: masuk memakai kredensial (scrypt + salt per pengguna) + MFA TOTP untuk
              peran berprivileged, rate limiting, proteksi replay kode, audit akses append-only —
              ADR-047. Kode cadangan sekali-pakai tersedia di menu Keamanan. Sandi demo ditampilkan
              terbuka karena seluruh data adalah simulasi.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
