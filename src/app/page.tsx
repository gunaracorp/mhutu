import Link from "next/link";
import { Icon } from "@/components/ui";

const MODUL = [
  {
    kode: "FND-01",
    nama: "Platform Core",
    desc: "Tenant, organisasi, cabang, pengguna, peran & permission granular, audit trail, notifikasi, idempotency.",
    status: "demo",
    icon: "dashboard",
  },
  {
    kode: "M1",
    nama: "Kepatuhan & Tata Kelola",
    desc: "Registry izin PPIU/PIHK, kalender masa berlaku, checklist bukti, kesiapan audit. Tanpa klaim kepatuhan otomatis.",
    status: "demo",
    icon: "perisai",
  },
  {
    kode: "M2",
    nama: "Paket & Inventori",
    desc: "Katalog paket, snapshot harga, keberangkatan, kuota kursi dengan pencegahan oversell transaksional.",
    status: "demo",
    icon: "paket",
  },
  {
    kode: "M3",
    nama: "Keuangan",
    desc: "Invoice, bukti pembayaran eksternal, alokasi, rekonsiliasi, jurnal double-entry (imutable, koreksi via reversal).",
    status: "demo",
    icon: "uang",
  },
  {
    kode: "M4",
    nama: "CRM & Agen",
    desc: "Pipeline lead, penugasan, follow-up terjadwal, komisi hanya dari penjualan nyata — tanpa skema rekrutmen.",
    status: "demo",
    icon: "leads",
  },
  {
    kode: "M5",
    nama: "Siklus Jamaah",
    desc: "Satu profil jamaah untuk seluruh divisi: dokumen, consent, booking, timeline, checklist kesiapan.",
    status: "demo",
    icon: "jamaah",
  },
  {
    kode: "M6",
    nama: "Operasi Lapangan",
    desc: "Grup, manifest, rooming, tugas petugas, insiden/SOS dengan SOP eskalasi manusia, antrean offline terbatas.",
    status: "peta_jalan",
    icon: "kalender",
  },
  {
    kode: "M7",
    nama: "Kesehatan & Keselamatan",
    desc: "Data minimum, consent eksplisit, akses terbatas petugas berwenang — tidak pernah ke agen penjualan.",
    status: "peta_jalan",
    icon: "cek",
  },
  {
    kode: "M8",
    nama: "AI & Analitik",
    desc: "Copilot berbasis sumber terkurasi dengan kutipan, izin tenant, dan persetujuan manusia untuk aksi berisiko.",
    status: "peta_jalan",
    icon: "audit",
  },
];

const ALUR = [
  {
    no: "01",
    judul: "Prospek masuk",
    desc: "Lead dari WhatsApp, Instagram, pameran, atau website masuk ke satu pipeline dengan sumber dan pemilik yang jelas.",
  },
  {
    no: "02",
    judul: "Jamaah & dokumen",
    desc: "Konversi lead menjadi profil jamaah sekali input — dokumen, consent, dan checklist mengalir ke semua divisi.",
  },
  {
    no: "03",
    judul: "Booking & pembayaran",
    desc: "Kursi direservasi atomik (anti-oversell), invoice terbit, bukti transfer direkonsiliasi sebelum konfirmasi.",
  },
  {
    no: "04",
    judul: "Keberangkatan terukur",
    desc: "Gate kesiapan dengan hard blocker, manifest, dan bukti proses — keputusan release berdasarkan bukti, bukan rata-rata.",
  },
];

function Chip({ tipe }: { tipe: string }) {
  if (tipe === "demo")
    return (
      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
        Ada di demo
      </span>
    );
  return (
    <span className="rounded-full bg-navy-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-navy-700">
      Peta jalan
    </span>
  );
}

export default function Landing() {
  return (
    <div className="bg-white">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-500 text-navy-950">
              <Icon name="kaaba" className="h-5 w-5" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-white">
              MHUTU<span className="text-gold-400">.</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-navy-100 md:flex">
            <a href="#modul" className="hover:text-white">Modul</a>
            <a href="#alur" className="hover:text-white">Cara Kerja</a>
            <a href="#keamanan" className="hover:text-white">Keamanan</a>
            <a href="#tata-kelola" className="hover:text-white">Tata Kelola</a>
          </nav>
          <Link href="/masuk" className="btn-gold btn-sm">
            Buka Demo
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="hero-pattern relative overflow-hidden">
        <div className="grid-lines absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-gold-500/10 px-3.5 py-1.5 text-xs font-semibold text-gold-300">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" />
              Prototype Fase 2 — berjalan dengan data sintetis
            </p>
            <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              Satu Platform. Satu Data.
              <br />
              <span className="bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent">
                Operasi yang Amanah.
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-navy-100 sm:text-lg">
              MHUTU adalah lapisan kerja harian penyelenggara haji &amp; umrah — dari prospek
              pertama, dokumen, pembayaran, hingga kepulangan jamaah. Setiap langkah meninggalkan
              bukti proses yang dapat diaudit.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link href="/masuk" className="btn-gold px-6 py-3 text-base">
                Masuk ke Back Office Demo
              </Link>
              <a href="#modul" className="btn border border-white/25 bg-white/5 px-6 py-3 text-base text-white hover:bg-white/10">
                Jelajahi 9 Modul
              </a>
            </div>
            <p className="mt-4 text-xs text-navy-200">
              Demo menampilkan alur kerja nyata dengan data simulasi — bukan penawaran, bukan bukti kemitraan resmi.
            </p>
          </div>

          {/* Mock dashboard */}
          <div className="relative mx-auto mt-14 max-w-4xl">
            <div className="rounded-2xl border border-white/15 bg-navy-900/80 p-3 shadow-2xl backdrop-blur">
              <div className="rounded-xl bg-white p-4 sm:p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    mhutu — kesiapan keberangkatan
                  </span>
                </div>
                <div className="grid gap-4 py-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">UMR-0101 · 12 Jan</p>
                    <p className="mt-1 text-lg font-bold text-navy-900">Belum Siap</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-[72%] rounded-full bg-amber-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">2 butir berisiko, 1 belum diketahui</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">UMR-V0203 · 20 Feb</p>
                    <p className="mt-1 text-lg font-bold text-navy-900">Siap Berangkat</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-full rounded-full bg-emerald-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">Seluruh gate terpenuhi</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Rekonsiliasi</p>
                    <p className="mt-1 text-lg font-bold text-navy-900">2 Antrean</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-[35%] rounded-full bg-sky-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">1 eksepsi perlu cek finance</p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-center text-[10px] font-semibold text-slate-500">
                  <span className="rounded-lg bg-navy-50 py-2 text-navy-800">CRM</span>
                  <span className="rounded-lg bg-navy-50 py-2 text-navy-800">Booking</span>
                  <span className="rounded-lg bg-navy-50 py-2 text-navy-800">Keuangan</span>
                  <span className="rounded-lg bg-gold-100 py-2 text-gold-700">Kepatuhan</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Masalah */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-gold-600">Mengapa MHUTU</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy-950">
              Masalah penyelenggara bukan kekurangan data —
              <span className="text-navy-600"> tetapi data yang tidak tertib.</span>
            </h2>
            <ul className="mt-6 space-y-4 text-sm leading-relaxed text-slate-600">
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <Icon name="bahaya" className="h-3.5 w-3.5" />
                </span>
                Input ganda di Excel, WhatsApp, dan buku — versi mana yang benar saat audit?
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <Icon name="bahaya" className="h-3.5 w-3.5" />
                </span>
                Status pembayaran tidak ketelusuran: cicilan masuk, siapa yang memverifikasi?
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <Icon name="bahaya" className="h-3.5 w-3.5" />
                </span>
                Dokumen jamaah tercecer; kesiapan keberangkatan ditelepon satu per satu.
              </li>
            </ul>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Prinsip MHUTU</p>
            <ul className="mt-4 space-y-4 text-sm leading-relaxed text-slate-700">
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Icon name="cek" className="h-3.5 w-3.5" />
                </span>
                <span><b>Satu input, semua divisi.</b> Profil jamaah diisi sekali; dokumen, pembayaran, dan manifest mengalir dari data yang sama.</span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Icon name="cek" className="h-3.5 w-3.5" />
                </span>
                <span><b>Setiap mutasi punya jejak.</b> Audit trail append-only: siapa, kapan, apa yang berubah, dari mana.</span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Icon name="cek" className="h-3.5 w-3.5" />
                </span>
                <span><b>Keputusan berbasis bukti.</b> Gate keberangkatan dengan hard blocker — bukan persentase rata-rata yang menyesatkan.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Modul */}
      <section id="modul" className="border-y border-slate-100 bg-navy-50/40 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-gold-600">Arsitektur modul</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy-950">
              Enam modul aktif di demo, tiga lagi di peta jalan
            </h2>
            <p className="mt-4 text-sm text-slate-600">
              Katalog modul mengikuti Developer Pack MHUTU — dibangun bertahap lewat gerbang kualitas,
              bukan dijual sebagai daftar fitur terpanjang.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MODUL.map((m) => (
              <div key={m.kode} className="card flex flex-col p-6 transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
                    <Icon name={m.icon} className="h-5 w-5" />
                  </span>
                  <Chip tipe={m.status} />
                </div>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-slate-400">{m.kode}</p>
                <h3 className="mt-1 text-base font-bold text-navy-950">{m.nama}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Alur */}
      <section id="alur" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-gold-600">Cara kerja</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy-950">
            Satu jamaah, satu timeline, dari lead hingga pulang
          </h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-4">
          {ALUR.map((a) => (
            <div key={a.no} className="relative">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-sm font-extrabold text-gold-400">
                {a.no}
              </div>
              <h3 className="mt-4 text-sm font-bold text-navy-950">{a.judul}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{a.desc}</p>
              {a.no !== "04" && (
                <span className="absolute -right-3 top-5 hidden text-slate-300 md:block" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Keamanan */}
      <section id="keamanan" className="bg-navy-950 py-20 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-gold-400">Keamanan &amp; privasi</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight">
                Data jamaah adalah amanah — dirancang terlindungi sejak hari pertama
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-navy-100">
                Prinsip desain di bawah ini menjadi target implementasi produksi (shared hosting maupun
                infrastruktur tingkat lanjut), mengikuti Developer Pack dan OWASP ASVS sebagai baseline pemeriksaan.
              </p>
              <div className="mt-6 flex flex-wrap gap-2 text-xs">
                {["RBAC + least privilege", "Paspor terenkripsi & ter-mask", "Consent tercatat", "Audit append-only", "Signed URL berumur pendek", "UU PDP 27/2022 sebagai rujukan"].map((t) => (
                  <span key={t} className="rounded-full border border-white/20 bg-white/5 px-3 py-1 text-navy-100">{t}</span>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { t: "Isolasi tenant", d: "Data antar perusahaan terpisah — diuji negatif pada setiap route, bukan hanya disembunyikan di UI." },
                { t: "Anti-oversell", d: "Reservasi kursi atomik dalam transaksi database; booking ganda dan oversell ditolak." },
                { t: "Uang = integer", d: "Nominal disimpan sebagai integer (tanpa floating point), setiap rupiah tertelusur ke sumber." },
                { t: "Outbox & idempotency", d: "Event terkirim atomik bersama mutasi; replay dan duplikasi request tidak menciptakan transaksi ganda." },
              ].map((k) => (
                <div key={k.t} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <h3 className="text-sm font-bold text-gold-300">{k.t}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-navy-100">{k.d}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Tata kelola */}
      <section id="tata-kelola" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="card overflow-hidden">
          <div className="grid lg:grid-cols-5">
            <div className="border-b border-slate-100 bg-navy-50/50 p-8 lg:col-span-2 lg:border-b-0 lg:border-r">
              <p className="text-xs font-bold uppercase tracking-widest text-gold-600">Tata kelola &amp; batas</p>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-navy-950">
                Apa yang MHUTU <span className="text-emerald-700">lakukan</span> — dan yang tidak
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                Kepercayaan dibangun dari batas kewenangan yang jelas, bukan klaim besar. Dokumen
                blueprint MHUTU menetapkan larangan-larangan berikut sebagai bagian tidak terpisahkan dari produk.
              </p>
            </div>
            <div className="grid gap-0 sm:grid-cols-2 lg:col-span-3">
              <div className="border-b border-slate-100 p-6 sm:border-r">
                <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-700">MHUTU melakukan</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-600">
                  <li>Mengelola pencatatan, bukti, invoice, dan rekonsiliasi</li>
                  <li>Menyiapkan data &amp; checklist untuk proses resmi</li>
                  <li>Memberi dashboard keputusan berbasis data yang jelas sumbernya</li>
                  <li>Mengeskalasi keputusan agama/medis/legal ke manusia berwenang</li>
                </ul>
              </div>
              <div className="p-6">
                <h3 className="text-xs font-bold uppercase tracking-wide text-rose-700">MHUTU tidak melakukan</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-600">
                  <li>Menggantikan SISKOHAT, Siskopatuh, Nusuk, atau sistem resmi lainnya</li>
                  <li>Menjadi bank, escrow, atau penampung dana jamaah</li>
                  <li>Menerbitkan fatwa, diagnosis, atau opini hukum</li>
                  <li>Menampilkan klaim &ldquo;terverifikasi resmi&rdquo; tanpa bukti yang valid</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-slate-100 bg-gradient-to-b from-navy-50 to-white py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-extrabold tracking-tight text-navy-950">
            Lihat sendiri alur kerjanya
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-600">
            Masuk sebagai direktur, finance, sales, operasional, atau kepatuhan — masing-masing peran
            melihat menu dan data berbeda, persis seperti prinsip least privilege yang dirancang untuk produksi.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/masuk" className="btn-primary px-6 py-3 text-base">
              Buka Back Office Demo
            </Link>
            <a href="#modul" className="btn-ghost px-6 py-3 text-base">
              Pelajari Modul
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-gold-400">
                <Icon name="kaaba" className="h-4 w-4" />
              </span>
              <span className="font-extrabold tracking-tight text-navy-950">MHUTU</span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              Prototype demonstrasi. Seluruh data pada demo adalah data sintetis. MHUTU adalah sistem
              pendukung operasional; ia tidak menggantikan SISKOHAT, Siskopatuh, Nusuk, atau sistem
              resmi lainnya, bukan penemu fatwa, dan bukan penampung dana jamaah. Angka penghematan
              bersifat hipotesis bisnis, bukan janji.
            </p>
          </div>
          <p className="mt-6 border-t border-slate-100 pt-5 text-[11px] text-slate-400">
            © 2026 MHUTU — Manajemen Haji &amp; Umrah Terpadu · Prototype Fase 2
          </p>
        </div>
      </footer>
    </div>
  );
}
