import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/ui";

/* ============================================================
   MHUTU Landing — "Zamrud Haji Luxe · Grand Edition" (Batch 13)
   100% server component — tanpa client JS, tanpa dependensi baru,
   animasi hanya transform/opacity (GPU) — tetap ringan dibuka.
   Semua angka & klaim diambil dari bukti repo (469 PASS, 80 model,
   81 tabel, 45 ADR) — tanpa klaim palsu (Prinsip Section 7).
   ============================================================ */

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
    desc: "Invoice, bukti pembayaran eksternal, alokasi, rekonsiliasi, jurnal double-entry (immutable, koreksi via reversal).",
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
    status: "demo",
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
    status: "demo",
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

const PERAN = [
  {
    nama: "Direktur",
    icon: "dashboard",
    desc: "Dashboard KPI lintas divisi, arsip audit berversi, keputusan langganan SaaS, persetujuan usulan tindakan berisiko.",
    bukti: "Approval MFA + arsip audit terverifikasi hash",
  },
  {
    nama: "Finance",
    icon: "uang",
    desc: "Jurnal double-entry immutable, rekonsiliasi bukti transfer, AR/AP & aging, refund multi-level dengan jejak.",
    bukti: "INV-2026-0009 lunas · RCP-2026-0008 85,5 jt terekonsiliasi",
  },
  {
    nama: "Sales & CRM",
    icon: "leads",
    desc: "Pipeline lead ber-state machine, follow-up terjadwal, konversi ke jamaah, komisi hanya dari penjualan nyata.",
    bukti: "Komisi strukturen anti-siklus + rekap SPT PPh 23",
  },
  {
    nama: "Operasional",
    icon: "kalender",
    desc: "Keberangkatan dengan gate kesiapan, rooming auto-assign per gender, scanner bagasi QR, penugasan bus kapasitas keras.",
    bukti: "UMR-V0203 gate hijau · rooming kapasitas diverifikasi",
  },
  {
    nama: "Kepatuhan",
    icon: "perisai",
    desc: "Registry izin PPIU/PIHK dengan peringatan jatuh tempo, laporan kepatuhan, arsip audit, verifikasi rantai hash.",
    bukti: "PIHK jatuh tempo 28 hari tampil sebagai peringatan",
  },
];

const BUKTI_KEAMANAN = [
  {
    t: "MFA TOTP standar resmi",
    d: "RFC 4226/6238 murni Node crypto — dibuktikan 10/10 vektor uji resmi RFC. Anti-replay, 8 kode cadangan sekali-pakai, provisioning QR server-side.",
    icon: "perisai",
  },
  {
    t: "Kripto AES-256-GCM",
    d: "Secret OTP dan data sensitif terenkripsi AES-256-GCM; kata sandi di-hash scrypt dengan salt per-pengguna + kebijakan kekuatan & riwayat anti pakai-ulang.",
    icon: "brankas",
  },
  {
    t: "Audit tamper-evident",
    d: "Rantai hash append-only: 5.200 event diverifikasi ulang penuh dalam 84 ms. Satu baris diutak-atik — terdeteksi tepat di entryNo-nya.",
    icon: "audit",
  },
  {
    t: "Isolasi tenant nyata",
    d: "IDOR lintas-tenant diuji 4 arah — ditolak 404/redirect deny-by-default di setiap route, bukan sekadar disembunyikan di UI.",
    icon: "portal",
  },
  {
    t: "Anti-oversell atomik",
    d: "10 booking paralel pada sisa 3 kursi: tepat 3 sukses, 7 ditolak dengan err=oversell. Reservasi dalam satu transaksi database.",
    icon: "booking",
  },
  {
    t: "Retensi ter-audit",
    d: "Purge siklus-hidup hanya menyentuh data yang diizinkan; tabel immutable (jurnal, invoice, audit) tidak pernah disentuh — jejak RetentionRun tersimpan.",
    icon: "jam",
  },
];

const HARGA = [
  {
    kode: "BASIC",
    nama: "Basic",
    harga: "Rp499.000",
    unit: "per bulan / tenant",
    desc: "Untuk travel yang baru merapikan operasi: CRM, jamaah, booking, keuangan inti.",
    poin: ["5 pengguna", "CRM + Jamaah + Booking", "Invoice & rekonsiliasi", "Audit trail dasar"],
    populer: false,
  },
  {
    kode: "PRO",
    nama: "Pro",
    harga: "Rp1.499.000",
    unit: "per bulan / tenant",
    desc: "Untuk operasi multi-divisi: keuangan penuh, komisi strukturen, rooming, kepatuhan.",
    poin: ["25 pengguna", "Semua modul inti + AR/AP + aset", "Tanya Data + usulan tindakan", "MFA + arsip audit", "Ekspor CSV & bundel portabilitas"],
    populer: true,
  },
  {
    kode: "ENTERPRISE",
    nama: "Enterprise",
    harga: "Rp4.999.000",
    unit: "per bulan / tenant",
    desc: "Untuk grup multi-cabang: kuota besar, retensi lanjutan, onboarding terpandu.",
    poin: ["Pengguna disesuaikan", "Multi-cabang & pengadaan", "Payroll + perencanaan tahunan", "Retensi & purge ter-audit", "Prioritas dukungan"],
    populer: false,
  },
];

const FAQ = [
  {
    q: "Apakah data di demo ini nyata?",
    a: "Tidak. Seluruh data demo adalah sintetis — dibuat oleh seed skrip, bukan data jamaah sungguhan. Ini ditegaskan di setiap halaman demo dan merupakan prinsip proyek: tidak ada klaim palsu.",
  },
  {
    q: "Apa bedanya Tanya Data dengan chatbot AI biasa?",
    a: "Tanya Data (Ask MHUTU) adalah copilot analitik read-only: jawaban deterministik dari data tenant Anda dengan sitasi record — bukan teks yang dikarang model. Untuk aksi berisiko, mesin aturan hanya mengusulkan; eksekusi wajib disetujui manusia berwenang (pemisahan pembuat ≠ penyetuju).",
  },
  {
    q: "Apakah MHUTU menggantikan SISKOHAT, Siskopatuh, atau Nusuk?",
    a: "Tidak, dan itu disengaja. MHUTU adalah sistem pendukung operasional internal: mengelola pencatatan, bukti, invoice, rekonsiliasi, dan checklist untuk proses resmi. Sistem pemerintah tetap satu-satunya jalur proses resmi.",
  },
  {
    q: "Bagaimana dengan keamanan data jamaah?",
    a: "Data jamaah diperlakukan sebagai amanah: RBAC least-privilege deny-by-default, MFA TOTP standar RFC, enkripsi AES-256-GCM untuk secret, audit append-only tamper-evident, dan rujukan UU PDP 27/2022 sebagai baseline pemeriksaan. Bukti pengujian terbuka di repo.",
  },
  {
    q: "Stack produksinya apa?",
    a: "Prototype ini dibangun Next.js 16 + TypeScript + Prisma sebagai bukti alur kerja dan baseline UI/UX. Jalur produksi shared hosting mengikuti Developer Pack: Laravel 13 + PHP 8.3–8.5 + MySQL 8.4 dengan schema baseline 81 tabel yang sudah disiapkan.",
  },
  {
    q: "Bagaimana skema harga ditentukan?",
    a: "Katalog harga di halaman ini adalah katalog demo (BASIC/PRO/ENTERPRISE tersimpan di database dan dipakai modul langganan SaaS). Harga final ditetapkan lewat kontrak menyesuaikan skala operasi — bukan penawaran mengikat.",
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
    <span className="rounded-full bg-pine-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-pine-700">
      Peta jalan
    </span>
  );
}

export default function Landing() {
  return (
    <div className="bg-white">
      {/* ================= Navbar ================= */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-pine-950/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="logo-chip flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl">
              <Image
                src="/logo-mhutu.jpg"
                alt="Logo MHUTU — Manajemen Haji & Umrah Terpadu"
                width={40}
                height={40}
                className="h-10 w-10 object-contain"
                priority
              />
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-extrabold tracking-tight text-white">
                MHUTU<span className="text-zamrud-400">.</span>
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-pine-300 sm:block">
                Manajemen Haji &amp; Umrah Terpadu
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-pine-100 lg:flex">
            <a href="#modul" className="transition hover:text-zamrud-300">Modul</a>
            <a href="#tanya" className="transition hover:text-zamrud-300">Tanya Data</a>
            <a href="#keamanan" className="transition hover:text-zamrud-300">Keamanan</a>
            <a href="#harga" className="transition hover:text-zamrud-300">Harga</a>
            <a href="#faq" className="transition hover:text-zamrud-300">FAQ</a>
          </nav>
          <Link href="/masuk" className="btn-zamrud btn-sm shrink-0">
            Buka Demo
          </Link>
        </div>
        <div className="zamrud-hairline absolute inset-x-0 bottom-0" aria-hidden="true" />
      </header>

      {/* ================= Hero ================= */}
      <section className="hero-pattern relative overflow-hidden">
        <div className="grid-lines absolute inset-0" aria-hidden="true" />
        <div
          className="pattern-arabesque absolute inset-0 opacity-[0.07] [mask-image:radial-gradient(75%_65%_at_50%_38%,black,transparent)]"
          aria-hidden="true"
        />
        <div className="aurora drift left-[-140px] top-[6%] h-80 w-80 bg-zamrud-500/20" aria-hidden="true" />
        <div className="aurora drift right-[-120px] top-[34%] h-96 w-96 bg-emerald-500/10 [animation-delay:2.2s]" aria-hidden="true" />

        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-20">
          <div className="rise mx-auto max-w-3xl text-center">
            {/* Logo hero */}
            <div className="logo-chip float-soft mx-auto mb-7 flex h-24 w-24 items-center justify-center rounded-3xl shadow-[0_20px_60px_-20px_rgba(0,152,75,0.55)]">
              <Image
                src="/logo-mhutu.jpg"
                alt="Logo MHUTU"
                width={96}
                height={96}
                className="h-24 w-24 object-contain"
                priority
              />
            </div>

            <p className="glass-light mx-auto inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-zamrud-300">
              <span className="dot-live h-1.5 w-1.5 rounded-full bg-zamrud-400" />
              Prototype Fase 2 · 469 verifikasi otomatis PASS · data sintetis
            </p>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-6xl">
              Operating System Penyelenggara
              <br />
              <span className="text-zamrud-gradient">Haji &amp; Umrah Terpadu.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pine-100 sm:text-lg">
              Dari prospek pertama, dokumen, pembayaran, hingga jamaah pulang — satu platform dengan
              bukti proses yang dapat diaudit di setiap langkah. Dibangun dengan disiplin gerbang
              kualitas: <b className="text-white">469 uji PASS</b>, audit tamper-evident, dan keamanan
              berlapis.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link href="/masuk" className="btn-zamrud px-7 py-3.5 text-base">
                Masuk ke Back Office Demo
              </Link>
              <a href="#modul" className="btn glass-light px-7 py-3.5 text-base text-white hover:bg-white/[0.14]">
                Jelajahi 30+ Modul Kerja
              </a>
            </div>
            <p className="mt-4 text-xs text-pine-200">
              Demo alur kerja nyata dengan data simulasi — bukan penawaran, bukan bukti kemitraan resmi.
            </p>
          </div>

          {/* Strip statistik — angka nyata dari repo */}
          <div className="mx-auto mt-12 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { n: "469", t: "Uji verifikasi PASS" },
              { n: "80", t: "Model data" },
              { n: "81", t: "Tabel baseline MySQL" },
              { n: "41", t: "Halaman kerja" },
              { n: "45", t: "Keputusan arsitektur (ADR)" },
            ].map((s, i) => (
              <div key={s.t} className={`glass-dark rise rise-d${(i % 4) + 1} rounded-2xl px-4 py-3.5 text-center`}>
                <p className="text-zamrud-gradient text-2xl font-extrabold tracking-tight">{s.n}</p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-pine-200">{s.t}</p>
              </div>
            ))}
          </div>

          {/* Mock dashboard + kartu mengambang */}
          <div className="relative mx-auto mt-14 max-w-4xl">
            <div
              className="absolute -inset-6 rounded-[2rem] bg-gradient-to-r from-zamrud-500/15 via-transparent to-emerald-500/10 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative rounded-2xl border border-zamrud-500/25 bg-pine-900/85 p-3 shadow-[0_40px_80px_-40px_rgba(4,18,12,0.9)] ring-1 ring-white/10 backdrop-blur">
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
                    <p className="mt-1 text-lg font-bold text-pine-900">Belum Siap</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-[72%] rounded-full bg-amber-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">2 butir berisiko, 1 belum diketahui</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">UMR-V0203 · 20 Feb</p>
                    <p className="mt-1 text-lg font-bold text-pine-900">Siap Berangkat</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-full rounded-full bg-emerald-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">Seluruh gate terpenuhi</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Rekonsiliasi</p>
                    <p className="mt-1 text-lg font-bold text-pine-900">2 Antrean</p>
                    <div className="mt-2 h-1.5 rounded-full bg-slate-200">
                      <div className="h-1.5 w-[35%] rounded-full bg-sky-500" />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">1 eksepsi perlu cek finance</p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-center text-[10px] font-semibold text-slate-500">
                  <span className="rounded-lg bg-pine-50 py-2 text-pine-800">CRM</span>
                  <span className="rounded-lg bg-pine-50 py-2 text-pine-800">Booking</span>
                  <span className="rounded-lg bg-pine-50 py-2 text-pine-800">Keuangan</span>
                  <span className="rounded-lg bg-zamrud-100 py-2 text-zamrud-700">Kepatuhan</span>
                </div>
              </div>
            </div>

            {/* Kartu bukti mengambang — angka dari uji nyata */}
            <div className="glass-dark float-soft absolute -right-3 -top-8 hidden rounded-2xl px-4 py-3 shadow-2xl ring-1 ring-zamrud-400/30 lg:block [animation-delay:1.2s]">
              <p className="flex items-center gap-2 text-[11px] font-bold text-zamrud-300">
                <Icon name="audit" className="h-4 w-4" />
                Rantai audit
              </p>
              <p className="mt-1 text-xs text-pine-100">5.200 event · utuh · 84 ms</p>
            </div>
            <div className="glass-dark float-soft absolute -bottom-9 -left-4 hidden rounded-2xl px-4 py-3 shadow-2xl ring-1 ring-emerald-400/25 lg:block [animation-delay:2.6s]">
              <p className="flex items-center gap-2 text-[11px] font-bold text-emerald-300">
                <Icon name="booking" className="h-4 w-4" />
                Anti-oversell
              </p>
              <p className="mt-1 text-xs text-pine-100">10 paralel → 3 sah · 7 ditolak</p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Trust strip ================= */}
      <section className="border-b border-slate-100 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-2 px-4 sm:px-6">
          {[
            "CI GitHub Actions",
            "Audit hash-chain tamper-evident",
            "MFA TOTP RFC 4226/6238",
            "AES-256-GCM",
            "Anti-oversell atomik",
            "UU PDP 27/2022 sebagai rujukan",
          ].map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-pine-50/60 px-3.5 py-1.5 text-xs font-semibold text-pine-700">
              <Icon name="cek" className="h-3.5 w-3.5 text-emerald-600" />
              {t}
            </span>
          ))}
        </div>
      </section>

      {/* ================= Masalah → Jawaban ================= */}
      <section id="masalah" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="kicker">Mengapa MHUTU</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
              Masalah penyelenggara bukan kekurangan data —
              <span className="text-pine-600"> tetapi data yang tidak tertib.</span>
            </h2>
            <ul className="mt-7 space-y-4 text-sm leading-relaxed text-slate-600">
              {[
                "Input ganda di Excel, WhatsApp, dan buku — versi mana yang benar saat audit?",
                "Status pembayaran tidak ketelusuran: cicilan masuk, siapa yang memverifikasi?",
                "Dokumen jamaah tercecer; kesiapan keberangkatan ditelepon satu per satu.",
                "Komisi agen dihitung manual — sengketa muncul justru di bulan ramai.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                    <Icon name="bahaya" className="h-3.5 w-3.5" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="card-luxe card rounded-2xl border border-emerald-200 bg-emerald-50/60 p-7">
            <p className="kicker">Prinsip MHUTU</p>
            <ul className="mt-4 space-y-4 text-sm leading-relaxed text-slate-700">
              {[
                ["Satu input, semua divisi.", "Profil jamaah diisi sekali; dokumen, pembayaran, dan manifest mengalir dari data yang sama."],
                ["Setiap mutasi punya jejak.", "Audit trail append-only ber-hash: siapa, kapan, apa yang berubah, dari mana — dapat diverifikasi ulang."],
                ["Keputusan berbasis bukti.", "Gate keberangkatan dengan hard blocker — bukan persentase rata-rata yang menyesatkan."],
                ["Mesin mengusulkan, manusia memutuskan.", "Usulan tindakan berisiko wajib disetujui penyetuju yang berbeda dari pengusul."],
              ].map(([b, d]) => (
                <li key={b} className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Icon name="cek" className="h-3.5 w-3.5" />
                  </span>
                  <span><b>{b}</b> {d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ================= Peran (RBAC nyata) ================= */}
      <section id="peran" className="border-y border-slate-100 bg-pine-50/40 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="kicker">Lima peran, satu sistem</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
              Setiap divisi melihat persis yang menjadi tanggung jawabnya
            </h2>
            <p className="mt-4 text-sm text-slate-600">
              RBAC deny-by-default: menu, data, dan aksi dibatasi per peran — diuji negatif pada setiap
              route. Masuk ke demo dan rasakan perbedaannya antar peran.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PERAN.map((p) => (
              <div
                key={p.nama}
                className="card group flex flex-col p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(6,32,21,0.4)] hover:ring-1 hover:ring-zamrud-400/40"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-pine-800 to-pine-950 text-zamrud-300 ring-1 ring-white/15 transition-transform duration-300 group-hover:scale-110">
                  <Icon name={p.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold text-pine-950">{p.nama}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{p.desc}</p>
                <div className="zamrud-hairline mt-4 opacity-50" aria-hidden="true" />
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  Bukti: {p.bukti}
                </p>
              </div>
            ))}
            <div className="relative flex flex-col justify-center rounded-2xl bg-gradient-to-br from-pine-900 via-[#0B3222] to-[#07251a] p-6 text-center ring-1 ring-white/10">
              <div className="pattern-arabesque absolute inset-0 rounded-2xl opacity-[0.08]" aria-hidden="true" />
              <p className="relative text-sm font-bold text-white">Plus peran portal jamaah</p>
              <p className="relative mt-2 text-xs leading-relaxed text-pine-100">
                Login OTP dua langkah produksi-shaped untuk jamaah — data terbatas, consent tercatat,
                rate limit teruji.
              </p>
              <Link href="/portal" className="btn glass-light relative mt-4 justify-center text-xs text-white hover:bg-white/[0.14]">
                Lihat Portal Jamaah
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Tanya Data (Ask MHUTU) ================= */}
      <section id="tanya" className="relative scroll-mt-20 overflow-hidden bg-pine-950 py-20 text-white">
        <div
          className="pattern-arabesque absolute inset-0 opacity-[0.05] [mask-image:radial-gradient(80%_80%_at_50%_50%,black,transparent)]"
          aria-hidden="true"
        />
        <div className="aurora drift right-[-120px] top-[-60px] h-80 w-80 bg-zamrud-500/15" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <p className="kicker-dark">Ask MHUTU — AI yang bisa dipertanggungjawabkan</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Tanya Data: jawaban dari data Anda,
                <span className="text-zamrud-gradient"> dengan sitasi record.</span>
              </h2>
              <p className="mt-5 text-sm leading-relaxed text-pine-100 sm:text-base">
                Chatbot AI umum menjawab dengan teks yang terdengar meyakinkan. Tanya Data berbeda:
                copilot analitik <b className="text-white">read-only</b> yang menghitung dari database
                tenant Anda, menampilkan <b className="text-white">sitasi record</b> sebagai bukti, dan
                menolak dengan aman bila peran Anda tidak berwenang melihat datanya.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-pine-100">
                {[
                  "Jawaban deterministik — pertanyaan sama, data sama, jawaban sama",
                  "Sitasi record terlihat — Anda bisa cek sumbernya langsung",
                  "Penolakan aman untuk peran tanpa wewenang — bukan data bocor diam-diam",
                  "Usulan Tindakan: mesin aturan mengusulkan, DIREKTUR menyetujui & mengeksekusi",
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zamrud-500/20 text-zamrud-300">
                      <Icon name="cek" className="h-3 w-3" />
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Mock percakapan Tanya Data */}
            <div className="space-y-4">
              <div className="glass-light max-w-[85%] rounded-2xl rounded-bl-sm px-5 py-3.5 text-sm">
                &ldquo;Paket mana yang marginnya turun dibanding bulan lalu?&rdquo;
              </div>
              <div className="glass-dark float-soft ml-auto max-w-[92%] rounded-2xl rounded-br-sm border-zamrud-400/25 px-5 py-4 text-sm leading-relaxed">
                <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-zamrud-300">
                  <Icon name="analitik" className="h-4 w-4" />
                  Tanya Data · read-only
                </p>
                <p className="mt-2 text-pine-100">
                  2 paket dengan margin turun: <b className="text-white">UMR-0101</b> (−7,3 poin) dan{" "}
                  <b className="text-white">UMR-0214</b> (−2,1 poin). Penyumbang terbesar: biaya hotel
                  Mekkah naik 9% pada snapshot harga terbaru.
                </p>
                <div className="zamrud-hairline my-3" aria-hidden="true" />
                <p className="text-[11px] text-pine-200">
                  Sitasi: paket#12 · snapshot_harga#48 · jurnal#210-214
                </p>
              </div>
              <div className="glass-dark ml-auto max-w-[92%] rounded-2xl rounded-br-sm px-5 py-4 text-sm leading-relaxed">
                <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                  <Icon name="paket" className="h-4 w-4" />
                  Usulan Tindakan · menunggu setuju
                </p>
                <p className="mt-2 text-pine-100">
                  Mesin aturan mengusulkan: perbarui harga jual UMR-0101 mengikuti snapshot baru.
                  <br />
                  <span className="text-[11px] text-pine-200">
                    Pengusul: SALES · Eksekusi hanya setelah DIREKTUR menyetujui (MFA).
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Modul ================= */}
      <section id="modul" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="kicker">Arsitektur modul</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
              Sembilan modul inti, 30+ rute kerja — dibangun lewat gerbang kualitas
            </h2>
            <p className="mt-4 text-sm text-slate-600">
              Katalog modul mengikuti Developer Pack MHUTU. Status &ldquo;Ada di demo&rdquo; berarti
              alurnya benar-benar bisa Anda klik di back office — bukan sekadar daftar fitur terpanjang.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MODUL.map((m) => (
              <div
                key={m.kode}
                className="card group flex flex-col p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(6,32,21,0.4)] hover:ring-1 hover:ring-zamrud-400/40"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${
                      m.status === "demo"
                        ? "bg-gradient-to-br from-zamrud-300 via-zamrud-500 to-zamrud-700 text-pine-950 shadow-[0_6px_16px_-6px_rgba(0,152,75,0.6)]"
                        : "bg-gradient-to-br from-pine-700 to-pine-950 text-zamrud-300 ring-1 ring-white/15"
                    }`}
                  >
                    <Icon name={m.icon} className="h-5 w-5" />
                  </span>
                  <Chip tipe={m.status} />
                </div>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-widest text-slate-400">{m.kode}</p>
                <h3 className="mt-1 text-base font-bold text-pine-950">{m.nama}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{m.desc}</p>
                <div className="zamrud-hairline mt-4 opacity-50" aria-hidden="true" />
              </div>
            ))}
          </div>

          {/* Peta rute kerja tambahan */}
          <div className="card mt-8 rounded-2xl p-6">
            <p className="kicker">Dan 30+ rute kerja lainnya di demo</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                "jamaah", "booking", "paket", "keberangkatan", "rooming", "scan-bagasi",
                "keuangan", "ar-ap", "aset", "pengadaan", "pemasok", "inventaris",
                "crm", "leads", "komisi", "hris", "pajak", "laporan", "analitik",
                "kepatuhan", "audit", "vault", "sop", "survei", "kasus", "keamanan",
                "langganan", "notifikasi", "perencanaan", "proyeksi", "tanya",
              ].map((r) => (
                <span key={r} className="rounded-lg border border-slate-200 bg-pine-50/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-pine-700">
                  /app/{r}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= Keamanan ================= */}
      <section id="keamanan" className="relative scroll-mt-20 overflow-hidden bg-pine-950 py-20 text-white">
        <div
          className="pattern-arabesque absolute inset-0 opacity-[0.05] [mask-image:radial-gradient(80%_80%_at_50%_50%,black,transparent)]"
          aria-hidden="true"
        />
        <div className="aurora left-[-120px] bottom-[-80px] h-80 w-80 bg-pine-500/20" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="kicker-dark">Keamanan &amp; privasi</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Data jamaah adalah amanah — bukan klaim, tapi bukti uji
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-pine-100">
              Setiap butir di bawah ini punya uji verifikasi otomatis di repo — bukan slogan keamanan.
              Baseline pemeriksaan mengikuti OWASP ASVS; rujukan privasi UU PDP 27/2022.
            </p>
          </div>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {BUKTI_KEAMANAN.map((k) => (
              <div
                key={k.t}
                className="glass-dark rounded-2xl p-6 transition duration-300 hover:bg-white/[0.08] hover:ring-1 hover:ring-zamrud-400/30"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-zamrud-300 via-zamrud-500 to-zamrud-700 text-pine-950 shadow-[0_6px_16px_-6px_rgba(0,152,75,0.6)]">
                  <Icon name={k.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-sm font-bold text-zamrud-300">{k.t}</h3>
                <p className="mt-2 text-xs leading-relaxed text-pine-100">{k.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2 text-xs">
            {["RBAC + least privilege", "Paspor terenkripsi & ter-mask", "Consent tercatat", "Audit append-only", "Signed URL berumur pendek", "PWA offline terbatas"].map((t) => (
              <span key={t} className="glass-light rounded-full px-3.5 py-1.5 text-pine-100">{t}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ================= Alur ================= */}
      <section id="alur" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="kicker">Cara kerja</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
            Satu jamaah, satu timeline, dari lead hingga pulang
          </h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-4">
          {ALUR.map((a) => (
            <div key={a.no} className="relative">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pine-900 text-sm font-extrabold text-zamrud-400">
                {a.no}
              </div>
              <h3 className="mt-4 text-sm font-bold text-pine-950">{a.judul}</h3>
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

      {/* ================= Harga ================= */}
      <section id="harga" className="scroll-mt-20 border-y border-slate-100 bg-pine-50/40 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="kicker">Katalog langganan demo</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
              Transparan sejak awal — tiga tingkat, tanpa biaya tersembunyi
            </h2>
            <p className="mt-4 text-sm text-slate-600">
              Katalog ini tersimpan di database dan menggerakkan modul langganan SaaS dengan invariant
              tepat-satu-paket-aktif. Harga final ditetapkan lewat kontrak — bukan penawaran mengikat.
            </p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {HARGA.map((h) => (
              <div
                key={h.kode}
                className={`card relative flex flex-col p-7 ${
                  h.populer
                    ? "price-pop ring-2 ring-zamrud-400/60"
                    : ""
                }`}
              >
                {h.populer && (
                  <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-zamrud-300 via-zamrud-500 to-zamrud-700 px-4 py-1 text-[11px] font-extrabold uppercase tracking-widest text-pine-950 shadow-lg">
                    Paling laris
                  </span>
                )}
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">{h.kode}</p>
                <h3 className="mt-1 text-xl font-extrabold text-pine-950">{h.nama}</h3>
                <p className="mt-4">
                  <span className="text-3xl font-extrabold tracking-tight text-pine-950">{h.harga}</span>
                  <span className="ml-1 text-xs font-semibold text-slate-500">{h.unit}</span>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{h.desc}</p>
                <div className="zamrud-hairline my-5 opacity-60" aria-hidden="true" />
                <ul className="flex-1 space-y-2.5 text-sm text-slate-600">
                  {h.poin.map((p) => (
                    <li key={p} className="flex gap-2.5">
                      <Icon name="cek" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/masuk"
                  className={`mt-6 ${h.populer ? "btn-zamrud" : "btn btn-ghost"} justify-center`}
                >
                  Coba di Demo
                </Link>
              </div>
            ))}
          </div>
          <p className="mt-8 text-center text-xs text-slate-500">
            Angka instalasi &amp; konfigurasi final menyesuaikan skala operasi dan jalur hosting produksi.
          </p>
        </div>
      </section>

      {/* ================= Tata kelola ================= */}
      <section id="tata-kelola" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="card overflow-hidden">
          <div className="grid lg:grid-cols-5">
            <div className="border-b border-slate-100 bg-pine-50/50 p-8 lg:col-span-2 lg:border-b-0 lg:border-r">
              <p className="kicker">Tata kelola &amp; batas</p>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-pine-950">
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

      {/* ================= FAQ ================= */}
      <section id="faq" className="scroll-mt-20 border-t border-slate-100 bg-pine-50/40 py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="text-center">
            <p className="kicker">Pertanyaan umum</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-pine-950 sm:text-4xl">
              Hal yang paling sering ditanyakan
            </h2>
          </div>
          <div className="mt-10 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="faq-item card group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-sm font-bold text-pine-950">
                  {f.q}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pine-100 text-pine-700 transition-transform duration-300 group-open:rotate-45">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
                  </span>
                </summary>
                <p className="border-t border-slate-100 px-6 pb-5 pt-4 text-sm leading-relaxed text-slate-600">
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="border-t border-slate-200/70 bg-gradient-to-b from-pine-50 to-white py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pine-950 via-[#0B3222] to-[#07251a] px-8 py-14 text-center shadow-[0_40px_80px_-40px_rgba(4,18,12,0.8)] ring-1 ring-white/10">
            <div className="pattern-arabesque absolute inset-0 opacity-[0.08]" aria-hidden="true" />
            <div className="aurora drift left-1/2 top-[-90px] h-56 w-96 -translate-x-1/2 bg-zamrud-500/25" aria-hidden="true" />
            <div className="zamrud-hairline absolute inset-x-8 top-0" aria-hidden="true" />
            <div className="relative">
              <div className="logo-chip mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl">
                <Image src="/logo-mhutu.jpg" alt="Logo MHUTU" width={64} height={64} className="h-16 w-16 object-contain" />
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Lihat sendiri alur kerjanya
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-pine-100">
                Masuk sebagai direktur, finance, sales, operasional, atau kepatuhan — masing-masing peran
                melihat menu dan data berbeda, persis seperti prinsip least privilege yang dirancang untuk produksi.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/masuk" className="btn-zamrud px-6 py-3 text-base">
                  Buka Back Office Demo
                </Link>
                <a href="#harga" className="btn glass-light px-6 py-3 text-base text-white hover:bg-white/[0.14]">
                  Lihat Katalog Harga
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= Footer ================= */}
      <footer className="border-t border-slate-200/70 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="logo-chip flex h-11 w-11 items-center justify-center rounded-xl">
                <Image src="/logo-mhutu.jpg" alt="Logo MHUTU" width={44} height={44} className="h-11 w-11 object-contain" />
              </span>
              <span className="leading-tight">
                <span className="block font-extrabold tracking-tight text-pine-950">MHUTU</span>
                <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Manajemen Haji &amp; Umrah Terpadu
                </span>
                <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                  Zero Risk &amp; Zero Complain
                </span>
              </span>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              Prototype demonstrasi. Seluruh data pada demo adalah data sintetis. MHUTU adalah sistem
              pendukung operasional; ia tidak menggantikan SISKOHAT, Siskopatuh, Nusuk, atau sistem
              resmi lainnya, bukan penemu fatwa, dan bukan penampung dana jamaah. Angka penghematan
              bersifat hipotesis bisnis, bukan janji.
            </p>
          </div>
          <p className="mt-6 border-t border-slate-100 pt-5 text-[11px] text-slate-400">
            © 2026 MHUTU — Manajemen Haji &amp; Umrah Terpadu · Prototype Fase 2 · Batch 13 Zamrud Haji Luxe
          </p>
        </div>
      </footer>
    </div>
  );
}
