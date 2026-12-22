# MHUTU — MASTER BACKLOG (terkondensasi dari 25-Phase Build Roadmap)

Format ID: Pxx-xxx (mengikuti Master Prompt). Status: NOT_STARTED / IN_PROGRESS / DONE(demo) / BLOCKED / DEFERRED.
Legend: `DONE(demo)` = diimplementasi & teruji pada prototype Batch 1; belum = produksi.

## Phase 00 — Intake, Governance & Evidence
- P00-001 Source-of-truth register — DONE(demo) (docs/AI_PROJECT_STATE.md + sumber upload)
- P00-002 Governance & IP Decision Register (MUHDIN vs PT MHUTU Global Sistem) — BLOCKED: menunggu dokumen legal dari pemilik
- P00-003 RACI & jalur eskalasi — BLOCKED: menunggu penetapan stakeholder

## Phase 01 — Existing System & Shared Hosting Audit
- P01-001 Preflight hosting checklist Section 8.2 — BLOCKED: menunggu akses/data panel hosting dari pengguna
- P01-002 Proof-of-compatibility runtime (PHP/Laravel) — BLOCKED: PHP tidak tersedia di sandbox; jalankan di hosting staging

## Phase 02–05 — Discovery, PRD, IA, Design System
- P02-001 Pemetaan proses pilot — IN_PROGRESS (alur inti sudah dimodelkan di prototype; SOP perusahaan menunggu workshop)
- P03-001 PRD per modul + traceability — IN_PROGRESS (acceptance criteria Developer Pack dipakai sebagai baseline)
- P04-001 Sitemap & wireframe — DONE(demo) (navigasi per peran teruji)
- P05-001 Design system token — DONE(demo) (navy/emerald/gold, Plus Jakarta Sans, komponen aksesibel)

## Phase 06–08 — Arsitektur, Kontrak Data/API, Fondasi Platform
- P06-001 ADR — DONE (docs/DECISION_LOG.md ADR-001..006)
- P07-001 Migrasi SQL baseline → MySQL migrations Laravel — **BASELINE TERSEDIA (Batch 3: sql/mhutu_core_schema_mysql.sql, 27 tabel InnoDB)**; migrations Laravel sendiri NOT_STARTED (BLOCKED: butuh runtime Laravel)
- P07-002 Kontrak API REST /v1 (OpenAPI) — NOT_STARTED (openapi.yaml dari Developer Pack menjadi input)
- P08-001 Auth+MFA, session, RBAC, audit, outbox, idempotency versi Laravel — NOT_STARTED
- P08-002 Prototype Next.js sebagai referensi alur — DONE(demo)

## Phase 09–19 — Modul (status prototype)
- P09 Landing & CMS — DONE(demo) landing; CMS NOT_STARTED
- P10 CRM Leads & agen — DONE(demo); **komisi engine DONE(demo Batch 3)** (akrual saat rekonsiliasi, payout double-entry, pembatalan otomatis, halaman /app/komisi, ekspor CSV); komisi bertingkat/target NOT_STARTED
- P11 Pilgrim 360 & document vault — DONE(demo) profil/checklist/consent + **vault privat, magic bytes, sha256, signed URL HMAC 5 menit, scan stub EICAR, blokir/pulihkan (Batch 2)**; object storage + KMS + antivirus nyata NOT_STARTED
- P12 Paket, harga, inventori — DONE(demo) anti-oversell; HPP/kurs/kontrak pemasok NOT_STARTED
- P13 Booking & journey — DONE(demo) state machine + idempotensi; timeline jamaah NOT_STARTED
- P14 Finance core — DONE(demo) invoice/receipt/alokasi/rekonsiliasi/reversal/void **+ jurnal double-entry posting otomatis/pembalik, neraca saldo, buku jurnal, posting manual wajib berimbang, ekspor CSV (Batch 2) + refund dana penuh dua fase dengan jurnal REFUND & pembatalan komisi otomatis (Batch 3, ADR-010)**; jurnal hash-chain & laporan pajak NOT_STARTED
- P15 Compliance engine — DONE(demo) registry/tugas; rule registry versi regulasi NOT_STARTED
- P16 Procurement & supplier — NOT_STARTED
- P17 Operasi lapangan & PWA — readiness gate DONE(demo); **manifest + ikon PWA + theme color DONE(demo) Batch 2**; **PWA offline penuh (service worker + offline page) DONE(demo) Batch 6 (ADR-029)**; scanner kamera bagasi NOT_STARTED
- P18 Portal jamaah & keluarga — **DONE(demo): portal + upload Batch 4/5; OTP produksi dua langkah (hash timing-safe + AES, rate limit) DONE(demo) Batch 6 (ADR-028)**; OTP WA/SMS nyata menunggu provider
- P19 Notifikasi (email/WA adapter) — **scaffold in-app DONE(demo Batch 2)** (Notification model, halaman, badge unread per peran, notifikasi eksepsi otomatis, struktur i18n ID/EN/AR RTL-ready); **jenis adapter per tenant + dry-run + cron outbox `/api/cron/outbox` DONE(demo) Batch 6 (ADR-030)**; kredensial SMTP/gateway nyata menunggu hosting & perjanjian provider

## Phase 20–25 — AI, Integrasi, SaaS, Hardening, Pilot, Scale
- P20 Analitik & AI foundation — NOT_STARTED (prinsip AI safety sudah tertanam di copy & batasan)
- P21 Integrasi partner resmi — NOT_STARTED; status SEMUA integrasi = PLANNED/WAITING_FOR_APPROVAL
- P22 SaaS subscription & tenant ops — NOT_STARTED (multi-tenant di schema siap, UI belum)
- P23 Security hardening & UAT — NOT_STARTED (tenant isolation test suite perlu dibangun di Laravel)
- P24 Pilot produksi — NOT_STARTED
- P25 Scale & migrasi hosting — NOT_STARTED

## Utang teknis dari Batch 1 (wajib masuk Batch 2)
1. Concurrency test anti-oversell di MySQL (SELECT ... FOR UPDATE / optimistic lock). — TETAP TERBUKA (Batch 3)
2. Uji negatif IDOR lintas tenant otomatis (suite terjadwal di CI Laravel). — TETAP TERBUKA (Batch 3)
3. Soft delete & retention policy per kategori data. — TETAP TERBUKA (Batch 3)
4. Ekspor paket audit (PDF) dengan pencatatan peminta & hash. — TETAP TERBUKA (Batch 3)
5. PWA manifest + i18n struktur (ID dulu; AR/EN belakangan; RTL dirancang saat scope dibuka). — SEBAGIAN SELESAI Batch 2 (manifest + ikon + i18n scaffold; offline & pemasangan UI i18n = Batch 3+)

## Batch 2 — item terlaksana (18 Des 2026)
- B2-001 Jurnal double-entry + posting otomatis/pembalik — DONE(demo)
- B2-002 Laporan: neraca saldo, buku jurnal, posting manual wajib berimbang — DONE(demo)
- B2-003 Ekspor CSV (neraca & jurnal, BOM + `;` untuk Excel ID) — DONE(demo)
- B2-004 Brankas dokumen privat + signed URL + scan stub — DONE(demo)
- B2-005 Notifikasi in-app + badge per peran + scaffold i18n — DONE(demo)
- B2-006 PWA manifest + ikon + theme color — DONE(demo)
- B2-007 Publikasi GitHub (main) + situs demo GitHub Pages — DILAPORKAN DONE pada Batch 2, namun verifikasi API Batch 3 menunjukkan repo masih kosong; publikasi ulang & terverifikasi pada Batch 3 (lihat B3-006)

## Batch 3 — item terlaksana (18 Des 2026, "god mode tier max")
- B3-001 Engine komisi agen: akrual saat rekonsiliasi + payout double-entry + pembatalan otomatis (ADR-009) — DONE(demo)
- B3-002 Refund dana penuh dua fase + jurnal REFUND + rekalkulasi invoice (ADR-010) — DONE(demo)
- B3-003 Halaman /app/komisi (KPI, ringkasan agen, filter, payout, batal) + RBAC DIREKTUR/FINANCE — DONE(demo)
- B3-004 Ekspor CSV komisi via /api/export?jenis=komisi — DONE(demo)
- B3-005 Baseline MySQL 8.4: sql/mhutu_core_schema_mysql.sql (27 tabel, 1:1 dari schema.prisma) — DONE
- B3-006 Situs demo GitHub Pages interaktif di docs/ (landing + SPA 12 modul, RBAC, data sintetis localStorage) — DONE
- B3-007 Seed Batch 3 (komisi, refund, jurnal akrual, audit, outbox, notifikasi) — DONE

## Utang teknis dari Batch 3 (wajib masuk Batch 4)
1. Porting Laravel/MySQL nyata (migrations dari sql baseline + Blade views).
2. Komisi bertingkat/target penjualan + slip komisi PDF + laporan pajak.
3. Refund parsial multi-cicilan + approval multi-level (DIREKTUR → FINANCE).
4. Portal jamaah (P18) + PWA offline penuh + adapter email/WA nyata.
5. Concurrency test anti-oversell & IDOR suite di CI Laravel (dibawa dari Batch 1).

## Batch 4 — item terlaksana (18 Des 2026, "god mode tier max II")
- B4-001 Komisi bertingkat (CommissionTier, mode `tiered`, snapshot tierName) + target penjualan agen + progress bar — DONE(demo) (ADR-012)
- B4-002 Payout komisi memotong PPh 23 (jurnal 3 arah: DR 2-2200 / CR 1-1000 netto / CR 2-2300) + akun 2-2300 Utang Pajak PPh 23 — DONE(demo)
- B4-003 Slip komisi siap cetak `/app/komisi/[id]/slip` (bruto/potongan/netto/ttd) + modal slip pada demo SPA — DONE(demo)
- B4-004 Laporan pajak `/app/pajak` (rekap bulanan + daftar bukti potong) + ekspor CSV `jenis=pajak` + RBAC DIREKTUR/FINANCE — DONE(demo)
- B4-005 Refund parsial multi-cicilan (kind/cicilan) + sisa refundable guard — DONE(demo) (ADR-011)
- B4-006 Approval multi-level refund: L1 DIREKTUR → L2 FINANCE → proses FINANCE + guard peran + notifikasi per tahap — DONE(demo)
- B4-007 Portal Jamaah `/portal` (login kode booking + 4 digit HP, dashboard status/pembayaran/dokumen/keberangkatan/program, audit PORTAL_LOGIN) — DONE(demo) (P18, ADR-013)
- B4-008 Analitik `/app/analitik` (tren penerimaan, funnel CRM, okupansi, rasio komisi, top agen vs target) — DONE(demo) (P20 foundation)
- B4-009 Demo GitHub Pages v2: 4 modul baru (pajak, analitik, refund pipeline, komisi tiered+slip), data v2, CSS grid2 + slip print — DONE
- B4-010 Baseline MySQL 8.4 diperbarui: commission_tiers + kolom baru agents/commissions/refunds (28 tabel) — DONE
- B4-011 Seed Batch 4: AG-004 tiered + b10/b11 + KMS-2026-0002 + RFD-2026-0002 + audit/outbox/notifikasi — DONE

## Utang teknis dari Batch 4 (wajib masuk Batch 5)
1. Porting Laravel/MySQL nyata (migrations dari sql baseline + Blade views) — butuh runtime PHP (menunggu akses hosting).
2. Portal: OTP WhatsApp/SMS nyata + rate limit + hash (login 4-digit HP hanyalah demo); upload dokumen via portal.
3. PWA offline penuh (service worker) + pemasangan i18n ID/EN/AR ke UI.
4. Komisi strukturen multi-level + slip PDF nyata + format SPT Masa PPh 23 resmi.
5. Concurrency test anti-oversell & IDOR suite di CI Laravel (dibawa dari Batch 1).
6. Refund: approval atas dasar kebijakan (mis. potongan pembatalan %) belum dimodelkan — saat ini refund parsial = nominal penuh yang diinput finance.

## Ditutup di Batch 5 (penyempurnaan benchmark — lihat docs/FEATURE_STATUS.md)

- F003 config berversi + F051 onboarding (ADR-019) · F010 P&L keberangkatan ·
  F011 revaluasi · F012 anomali · F014 fee kanal (ADR-020) · F015/F016 inventaris +
  readiness (ADR-021) · F018 skor lead explainable · F034 varians · F035 kesehatan
  (ADR-022) · F019/F045 broadcast consent (ADR-023) · F025 manifest berversi ·
  F026 bagasi QR + kustodi · F028 ekspor regulator format umum (ADR-024) ·
  F031 portal agen · F042 upload portal (ADR-025) · F046 SOP berversi (ADR-026) ·
  F048 usulan tindakan human-in-the-loop (ADR-027) · F040 katalog publik ·
  F033 repeat purchase · F005/F007/F041 diperkuat bukti.

## Sisa benchmark (sengaja belum, dengan alasan)

- F020–F022 HRIS: menunggu keputusan privasi & review hukum payroll.
- F036 planning PESTEL: menunggu data pilot; UMI tetap rahasia.
- F037/F038 pembayaran VA/multi-metode nyata: BLOCKED eksternal (perjanjian bank/gateway).
- F043 konten ibadah: review ulama + lisensi konten dulu.
- F044 audio TGS: tidak layak di shared hosting (WebRTC managed Fase 26+).
- F049 bot kanal: Phase 23 (di belakang AI gateway).
- F052–F053 SLA/harga: legal review & studi harga independen.

## Ditutup di Batch 6 (produksi-kanal & luring — ADR-028..030)

- B6-001 OTP produksi portal jamaah & agen dua langkah (ADR-028): identitas → terbit OTP
  (sha256 hash timing-safe + AES-256-GCM utk pengiriman, TTL 5 menit, single-use, maks
  3 percobaan, rate limit 3/10 menit) → verifikasi → sesi. Kotak demo berlabel jelas saat
  tanpa adapter. Model `PortalOtp` + baseline MySQL `portal_otps` (50 tabel). — DONE(demo)
- B6-002 PWA offline penuh (ADR-029): `public/sw.js` (navigasi network-first → fallback
  `/offline.html`; aset statis cache-first; POST/API tak di-cache), registrasi root layout,
  aktivasi bersih cache lama. — DONE(demo)
- B6-003 Adapter notifikasi + cron outbox (ADR-030): jenis adapter per tenant (ConfigItem
  berversi), kredensial hanya env; dry-run eksplisit; `/api/cron/outbox` (x-cron-secret,
  503 tanpa env, 401 salah, 405 GET) kuras 50 baris/panggilan — pola cron shared hosting
  tanpa daemon. — DONE(demo, dry-run)
- B6-004 Verifikasi Batch 6: `verify-batch6.mjs` 17/17 PASS (DB) + `verify-batch6-http.mjs`
  13/13 PASS (HTTP) — total proyek 121 PASS. — DONE

## Ditutup di Batch 7 (operasi keberangkatan + komisi strukturen + CI — ADR-031..033)

- B7-001 Rooming list & penugasan bus (ADR-031): kamar double/triple/quad + bus dengan
  kapasitas HARD LIMIT server-side; satu jamaah = satu kamar & satu bus per keberangkatan
  (upsert = pindah); audit ROOM_/BUS_ASSIGNED. Halaman /app/rooming (DIR+OPS) + ekspor CSV. — DONE & VERIFIED
- B7-002 Scanner bagasi kamera (ADR-031): BarcodeDetector + fallback input manual identik
  + mode senior (huruf/tombol besar); transisi tetap state machine append-only. — DONE & VERIFIED
- B7-003 Komisi strukturen multi-level (ADR-032): rantai downline→upline maks 3 level,
  anti-siklus BFS, kaskade akrual dalam transaksi rekonsiliasi yang sama, ikut terbatal
  saat receipt di-reversal; halaman /app/komisi/struktur (DIR+FIN). — DONE & VERIFIED
- B7-004 Rekap & ekspor SPT Masa PPh 23 FORMAT UMUM (ADR-032): per masa per agen atas
  komisi PAID (NPWP agen berversi), disclaimer eksplisit bukan format resmi DJP. — DONE & VERIFIED
- B7-005 CI GitHub Actions (ADR-033): verify DB → build → verify HTTP per push/PR;
  preflight guard CRON_SECRET di verify-batch6-http. — DONE
- B7-006 Verifikasi Batch 7: verify-batch7.mjs 25/25 PASS (DB) + verify-batch7-http.mjs
  25/25 PASS (HTTP) — total proyek 172 PASS (DB 86 + HTTP 86), 52 model + 53 tabel MySQL. — DONE
- B7-007 Perbaikan hutang kualitas: seluruh 7 error lint dituntaskan (no-explicit-any,
  no-unescaped-entities, setState-dalam-effect) + 21 warning unused-vars dibersihkan —
  `npx eslint src` kini 0 error 0 warning. — DONE

## Sisa Batch 7+ (bukan demo, butuh infrastruktur/pemilik)

- Adapter email/WA dengan kredensial nyata (SMTP/gateway) — menunggu hosting + perjanjian
  provider; jalur worker sudah siap (putuskanOutbox → ulang/dead_letter).
- Porting Laravel 13 + MySQL 8.4 runtime — tetap BLOCKED (PHP tidak tersedia di sandbox).
- Integrasi partner resmi (VA bank, Siskohat/Siskopatuh bila diotorisasi) — BLOCKED eksternal.
- SPT Masa PPh 23 format RESMI DJP + slip komisi PDF (dompdf/tcpdf) — saat porting Laravel.
- Komisi strukturen: approval workflow perubahan struktur + laporan MLM-compliance.

## Ditutup di Batch 8 (approval & rooming cerdas — ADR-034..036)

- B8-001 Approval workflow perubahan struktur (ADR-034): usulan FINANCE/DIREKTUR → hanya
  DIREKTUR (≠ pengusul) memutuskan; anti-siklus divalidasi ulang saat approval (titik
  otoritatif tunggal); baris struktur hanya lahir dari usulan disetujui dalam transaksi
  yang sama; audit STRUKTUR_REQUEST_*; satu usulan terbuka per (tenant, downline, level).
  Model CommissionChangeRequest + baseline `commission_change_requests` (54 tabel). — DONE & VERIFIED
- B8-002 Laporan kepatuhan MLM deterministik (ADR-034): 5 pemeriksaan explainable (bps
  kumulatif ≤ 100% basis; konsentrasi upline; komisi tanpa penjualan langsung; kedalaman
  L3; usulan menunggu) + ekspor CSV `struktur_compliance` dengan disclaimer BUKAN penilaian
  hukum; RBAC modul struktur (DIR/FIN). — DONE & VERIFIED
- B8-003 Auto-assign kamar per gender (ADR-035): isi kamar existing satu-gender dulu, buka
  kamar baru K-01..; jamaah tanpa gender dilewati (tidak ditebak); hard limit tetap;
  audit ROOM_AUTO_RUN. — DONE & VERIFIED
- B8-004 Duplikasi rooming antar keberangkatan (ADR-035): usulan awal (bukan override),
  hanya jamaah yang ada di kedua keberangkatan; konflik dilaporkan per baris; opsi
  sertakan bus; audit ROOMING_DUPLICATED. — DONE & VERIFIED
- B8-005 Cetak SPT Masa PPh 23 print-view (ADR-036): /app/pajak/spt23/cetak per masa —
  NPWP, bukti, bruto, PPh, TOTAL, ttd; CSS print A4 + window.print(); disclaimer format
  umum tetap. — DONE & VERIFIED
- B8-006 FIX BUG: (1) inkonsistensi filter booking draft vs final di rooming Batch 7 —
  kini STATUS_BOOKING_ROOMING seragam + guard err=draft; (2) gap portabilitas F054 —
  bundel mhutu-export-v1 23 → 45 kumpulan entitas (seluruh tabel tenant Batch 4.5–8);
  (3) bug seed agents[3] vs agentTiered; (4) koreksi angka 172→171→240 di dokumen;
  (5) S1/S4/S10 verifikasi Batch 7 disinkronkan dengan evolusi skema. — DONE
- B8-007 Verifikasi Batch 8: verify-batch8.mjs 38/38 (DB) + verify-batch8-http.mjs 31/31
  (HTTP) — total proyek 240 PASS (DB 123 + HTTP 117), re-runnable 2× identik. — DONE

## Ditutup di Batch 9 (CRM/ERP FULL POWER — ADR-037..043, god mode tier max, tanpa hosting)

- B9-001 AR/AP & aging (ADR-037): bucket deterministik 0/1–30/31–60/61–90/>90 hari dari
  jatuh tempo; AR = invoice − alokasi non-reversed; AP = faktur pemasok; pembayaran dengan
  jurnal DR 2-2100 / CR 1-1000 + guard melebihi outstanding; aktivitas penagihan terhubung CRM.
  Halaman /app/ar-ap (DIR+FIN) + ekspor `ar_ap`. — DONE & VERIFIED
- B9-002 Aset tetap & penyusutan (ADR-038): garis lurus round((perolehan−sisa)/masa), snapshot
  monthlyAmount; run unik per (tenant, periode); jurnal DR 5-5400 / CR 1-1400. Halaman /app/aset
  + ekspor `aset`. — DONE & VERIFIED
- B9-003 Pengadaan closed-loop (ADR-039): PO bergaris → GR parsial (kumulatif ≤ qty PO — hard
  limit) → faktur bergaris → THREE-WAY MATCH toleransi 0 (mismatch harga/qty>GR/GR>PO; partial
  sah); faktur ter-match menimbulkan utang (DR 1-1500 Persediaan / 5-5100 / CR 2-2100).
  Halaman /app/pengadaan (DIR+FIN+OPS) + ekspor `pengadaan`. — DONE & VERIFIED
- B9-004 Inventaris full power (ADR-040): multi-gudang (saldo per gudang = Σ movement bertanda;
  TANPA denormalisasi ganda), TRANSFER_OUT/IN dua kaki, stock opname → PENYESUAIAN append-only,
  saran reorder. Ekstensi /app/inventaris. — DONE & VERIFIED
- B9-005 HRIS privacy-first (ADR-041, F020/F021/F022): karyawan ter-mask; presensi QR/manual
  unik per hari TANPA GPS wajib (lokasi bebas-teks + consent eksplisit); cuti hari inklusif
  divalidasi server; payroll draft→posting immutable (jurnal DR 5-5500 / CR 2-2500 + 2-2600
  potongan + CR 1-1000; identitas gross = pph + net + potongan); TER diisi pengguna dari tabel
  resmi (sistem tidak menebak; disclaimer); skrining kandidat deterministik dengan FAIRNESS
  GUARD (atribut usia/gender/agama/suku ditolak; bobot terbuka 40/30/30; keputusan manusia).
  Halaman /app/hris (DIR+FIN+OPS; gaji hanya DIR+FIN) + ekspor `payroll` (ganda RBAC). — DONE & VERIFIED
- B9-006 CRM full power (ADR-042): aktivitas terpadu (telepon/WA/kunjungan/email/penagihan)
  dengan penutupan ber-outcome WAJIB; Contact 360 lintas modul (booking+receipt+kasus+aktivitas);
  win/loss per sumber (rate null bila tanpa keputusan); pipeline stagnan >14 hari; referral
  agen/kontak. Halaman /app/crm (DIR+FIN+SALES). — DONE & VERIFIED
- B9-007 Rencana kerja tahunan explainable (ADR-043, F036): target bulanan × produk vs aktual
  receipt non-reversed satu sumber; lensa PESTEL BOBOT TERBUKA Σ=100 (validasi server);
  skor lingkungan = Σ(w×s)/100. Halaman /app/perencanaan (DIR+FIN) + ekspor `perencanaan`. — DONE & VERIFIED
- B9-008 FIX BUG Batch 9: (1) FK seed delete-order (leads kini merujuk agents — referral);
  (2) identitas payroll gross = pph + net + POTONGAN (kolom deduction_total + akun 2-2600 Utang
  Potongan Gaji agar jurnal 4 arah tetap berimbang); (3) sinkron S1/S4 verify-batch7 & S1/S2
  verify-batch8 dengan evolusi skema (≥53 model / ≥54 tabel); (4) modul RBAC ekspor untuk jenis
  baru (ar_ap/aset/pengadaan/perencanaan memakai modulnya sendiri — OPS kini sah ekspor pengadaan);
  (5) snapshot/restore penuh pada suite HTTP (payroll posted → draft + jurnal dihapus; GR uji
  + movemen dibersihkan + qtyOnHand direkonsiliasi) — re-runnable 3× identik. — DONE
- B9-009 Verifikasi Batch 9: verify-batch9.mjs 49/49 (DB) + verify-batch9-http.mjs 49/49
  (HTTP) — total proyek 338 PASS (DB 172 + HTTP 166), 74 model + 75 tabel MySQL. — DONE

## Sisa Batch 9+ (bukan demo, butuh infrastruktur/pemilik)
- Adapter email/WA dengan kredensial nyata; porting Laravel 13 + MySQL 8.4 (BLOCKED —
  PHP tidak tersedia di sandbox); integrasi partner resmi (BLOCKED eksternal);
  SPT format RESMI DJP + slip PDF dompdf (saat porting); approval multi-level untuk
  disposisi aset & payroll revisi; integrasi payroll → terima kasih UI i18n penuh.

## Ditutup di Batch 10 (SaaS Tenant Ops & Hardening — ADR-044..046, god mode tier max)

- B10-001 Langganan SaaS & kuota (ADR-044, P22): katalog paket di DB (BASIC 5 pengguna/30
  booking-bln/512 MB, PRO 15/150/5.120, ENTERPRISE 50/1.000/51.200), langganan berversi
  (baris lama ditutup endedAt, invariant tepat-1-aktif dijaga kode), guard kuota booking
  di server action sebelum transaksi reservasi, metering data nyata vs kuota ambang 80%
  TERBUKA, halaman /app/langganan (DIR+FIN; ubah paket hanya DIREKTOR), ekspor CSV
  `langganan`, bundel +1 entitas. — DONE & VERIFIED
- B10-002 Retensi & purge teraudit (ADR-045, utang teknis Batch 1 #3): hanya outbox
  selesai/dead_letter, OTP kedaluwarsa, notifikasi terbaca; jendela per tenant dari
  ConfigItem berversi (180/90/365 hari); tabel IMMUTABLE eksplisit (AuditEvent, jurnal,
  invoice, receipt, booking, komisi, RetentionRun) TIDAK disentuh; cron `/api/cron/purge`
  (x-cron-secret, 503/401/405, idempoten, batas 200/kategori FIFO) + manual DIREKTOR;
  jejak RetentionRun + AuditEvent RETENTION_PURGE; seksi retensi di /app/audit; ekspor
  CSV `retensi`. — DONE & VERIFIED
- B10-003 Hardening otomatis (ADR-046, utang teknis Batch 1 #1 & #2): suite HTTP
  menambahkan IDOR lintas-tenant 4 arah (tenant uji ephemeral → 404/redirect) dan
  CONCURRENCY anti-oversell nyata: 10 booking paralel pada 3 kursi → tepat 3 sukses,
  7 err=oversell, reserved=3; timeout transaksi booking 90 dtk + DATABASE_URL demo
  connection_limit=1 (SQLite serialize; MySQL produksi row-lock). — DONE & VERIFIED
- B10-004 FIX BUG/utang lintas batch: verify-batch9 (74/75 → ≥74/≥75) & verify-batch9-http
  (bundel 66 → ≥66) disinkronkan dengan evolusi skema; antrean tulis paralel SQLite tidak
  lagi mematikan transaksi (socket_timeout + transaction timeout). — DONE
- B10-005 Verifikasi Batch 10: verify-batch10.mjs 26/26 (DB) + verify-batch10-http.mjs
  28/28 (HTTP) — total proyek 392 PASS (DB 198 + HTTP 194), 77 model + 78 tabel MySQL,
  bundel 68 entitas, re-runnable 2× identik. — DONE

## Sisa Batch 10+ (bukan demo, butuh infrastruktur/pemilik)
- Invoice langganan platform + webhook pembayaran nyata (menunggu penyedia); studi harga
  independen (F053 tetap DESIGNED); MFA produksi; porting Laravel (BLOCKED — PHP sandbox);
  integrasi partner resmi (BLOCKED eksternal).

## Ditutup di Batch 11 (Keamanan Kredensial & Arsip Audit — ADR-047..048, god mode tier max)

- B11-001 MFA TOTP untuk peran berprivileged (ADR-047, P23 lanjutan): implementasi RFC 4226/6238
  murni Node crypto (HMAC-SHA-1, langkah 30 dtk, jendela ±1, 6 digit) — TANPA dependensi baru;
  secret per pengguna terenkripsi AES-256-GCM (kunci OTP_SECRET), provisioning QR otpauth
  server-side; verifikasi server dengan proteksi REPLAY (langkah+kode terakhir tersimpan,
  kode sama ditolak); kode cadangan 8 buah format XXXX-XXXX sekali-pakai (DB hash-only
  sha256(backup|salt|kode), usedAt append-only); matikan-MFA fail-closed (TOTP valid atau kode
  cadangan); audit penuh: MFA_SETUP_STARTED/ENABLED/DISABLED/BACKUP_REGENERATED/LOGIN_GAGAL/
  STATE_RUSAK + LOGIN_MFA_TOTP/LOGIN_MFA_BACKUP. Halaman /app/keamanan (semua peran bisa ganti
  sandi; provisioning MFA hanya DIREKTUR/FINANCE — deny-by-default di UI dan server action).
  Vektor resmi RFC 4226 Appendix D (10/10) membuktikan kripto benar. — DONE & VERIFIED
- B11-002 Kebijakan kata sandi P23 (ADR-047): scrypt + salt per pengguna (tidak pernah plaintext);
  ≥ 10 char, wajib besar+kecil+angka, maks 128, bukan email/nama (case-insensitive), anti
  pakai-ulang (aktif + 3 riwayat terakhir via PasswordHistory append-only); mustChangePassword
  memblokir semua halaman kecuali /app/keamanan (requireUser guard); seed sandi demo scrypt
  (ditampilkan terbuka di /masuk karena data sintetis). — DONE & VERIFIED
- B11-003 Login produksi-shaped (ADR-047): email+sandi (+kode MFA bila aktif) dengan pesan
  gagal generik (tanpa bocor), rate limit 8/5 menit per email (+jendela MFA terpisah), audit
  LOGIN_PASSWORD/LOGIN_MFA_TOTP/LOGIN_MFA_BACKUP/LOGIN_GAGAL; halaman /masuk menampilkan sandi
  demo + form kode MFA dua langkah. — DONE & VERIFIED
- B11-004 Arsip audit bundel terpisah (ADR-048): snapshot berversi rentang rantai ke
  AuditArchive (label unik per tenant, firstEntryNo/lastEntryNo/eventCount/lastHash/payloadSha256);
  AuditEvent TETAP tidak tersentuh (ADR-045); verifikasi mandiri di luar DB hidup
  (payloadArsip + sha256 + jangkar); server action DIREKTUR/KEPATUHAN (FINANCE baca);
  ekspor CSV jenis=arsip_audit (RBAC audit) + bundel mhutu-export-v1 68→69 entitas.
  Uji skala: rantai 5.200 event nyata UTUH, verifikasi rekomputasi penuh < 0,1 detik,
  tamper satu baris terdeteksi tepat pada entryNo-nya + pulih (re-runnable); arsip 2.000
  event terverifikasi; payload diubah 1 char → verifikasi GAGAL. — DONE & VERIFIED
- B11-005 Utang lintas batch: seed rantai audit demo dilengkapi (audit sintetis kini
  ber-hash + arsip seed-2026-12); cleanup suite HTTP TIDAK PERNAH menghapus baris audit
  (append-only — menghapus di tengah rantai merusak hash chain); batch10-http memuat .env
  (pola batch6) agar CRON_SECRET uji = server; verify-batch10 S1/S2 disinkron (≥77 model /
  ≥78 tabel). — DONE
- B11-006 Verifikasi Batch 11: verify-batch11.mjs 39/39 (DB) + verify-batch11-http.mjs
  38/38 (HTTP) — total proyek **469 PASS (DB 237 + HTTP 232)**, 80 model + 81 tabel MySQL,
  bundel 69 entitas; kedua suite re-runnable (email uji unik per run; state demo dipulihkan).
  — DONE

## Sisa Batch 11+ (bukan demo, butuh infrastruktur/pemilik)
- MFA produksi: rate limit terdistribusi per-IP, kunci enkripsi di HSM/KMS
  (sesi signed-token + rotasi + daftar perangkat — SELESAI di Batch 14/ADR-051);
  invoice langganan platform + webhook pembayaran nyata (menunggu penyedia);
  porting Laravel (BLOCKED — PHP sandbox); integrasi partner resmi (BLOCKED eksternal).

## Ditutup di Batch 14 (Hardening Sesi — ADR-051, god mode tier max)

- B14-001 Sesi signed-token (ADR-051): cookie `v1.<token-256bit>.<HMAC-SHA256>`;
  DB menyimpan hash token saja (UserSession.tokenHash UNIQUE) + prefix tampilan 12
  karakter; kunci HMAC scrypt dari SESSION_SECRET (fallback OTP/VAULT) — TANPA
  dependensi baru; fail-closed terhadap cookie legacy id-mentah, token dimanipulasi,
  MAC tak dikenal, sesi dicabut, kedaluwarsa 12 jam, tenant suspended (diuji eksplisit
  S14-08..12, H14-6..8). — DONE & VERIFIED
- B14-002 Rotasi + pencabutan (ADR-051): ganti sandi (P23) → token perangkat ini
  dirotasi + SEMUA perangkat lain dicabut (rotasi_sandi); logout = pencabutan
  server-side; cabut satuan / cabut lainnya dengan validasi kepemilikan server
  (anti-IDOR); audit SESSION_CREATED/ROTATED/REVOKED/REVOKED_OTHERS. — DONE & VERIFIED
- B14-003 Daftar perangkat aktif (ADR-051): seksi "Perangkat & Sesi Aktif" di
  /app/keamanan (semua peran) — label perangkat dari UA (Chrome/Safari/Firefox/Edge ×
  OS), masuk via sandi/TOTP/kode cadangan, terakhir aktif (throttle 60 dtk), KPI jumlah
  perangkat, tombol cabut per baris + "Cabut semua perangkat lain". — DONE & VERIFIED
- B14-004 Suite lama naik kelas: 7 suite HTTP memalsukan cookie id-mentah kini menanam
  sesi nyata bertanda tangan (token hash-only, marker MHUTU-UJI-B14-HTTP, cleanup
  re-runnable awal+akhir); FK guard pengguna uji (UserSession → User); batch11-http
  menangkap rotasi cookie e2e saat ganti sandi (H11-9b); batch10-http sesi tenant-uji
  signed; S1/S2 verify-batch11 disinkron (≥80 model / ≥81 tabel). — DONE
- B14-005 Verifikasi Batch 14: verify-batch14.mjs 37/37 (DB) + verify-batch14-http.mjs
  23/23 (HTTP) — total proyek **530 PASS (DB 274 + HTTP 256)**, 81 model + 82 tabel
  MySQL, bundel 69 entitas; re-runnable. — DONE

## Sisa Batch 14+ (bukan demo, butuh infrastruktur/pemilik)
- Rate limit terdistribusi per-IP; kunci kripto di HSM/KMS; MFA produksi lanjutan;
  invoice langganan platform + webhook pembayaran nyata (menunggu penyedia);
  i18n EN/AR-RTL penuh di UI belakang (Batch 15); halaman kepatuhan publik
  (sisa Batch 8); porting Laravel (BLOCKED — PHP sandbox); integrasi partner resmi
  (BLOCKED eksternal).
