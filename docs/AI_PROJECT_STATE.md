# MHUTU — AI PROJECT STATE (Checkpoint Batch 1 — diperbarui s.d. Batch 14)

Tanggal checkpoint terakhir: 22 Desember 2026
Sesi: Batch 14 — Hardening Sesi (god mode tier max) · terakhir diperbarui: Batch 14
Status keseluruhan: IMPLEMENTED & TESTED (demo) — bukan produksi
Bukti agregat: 9 suite DB (16+27+17+25+38+49+26+39+37 = 274 PASS) + 9 suite HTTP
(18+30+13+25+31+49+28+39+23 = 256 PASS) — total **530 PASS**, 81 model + 82 tabel MySQL,
bundel mhutu-export-v1 69 entitas. Checkpoint per batch: cari "Checkpoint Batch N"
di bawah (Batch 8, 9, 10, 11, 14).

## Konteks

- Produk: MHUTU — Manajemen Haji & Umrah Terpadu (mhutu.web.id)
- Sumber kebenaran: Master Build Protocol OMNIMASTER NEXUS + System Architecture Master
  Document + Developer Pack (SQL baseline, acceptance criteria, deployment runbook).
- Batas kewenangan dipatuhi: tidak ada klaim kemitraan resmi, tidak ada data jamaah
  sungguhan, semua data demo adalah sintetis.

## Keputusan stack (penting — lihat DECISION_LOG.md ADR-001)

- Sandbox eksekusi ini TIDAK memiliki PHP, sehingga Laravel tidak dapat dijalankan di sini.
- Prototype dibangun Next.js 16 + TypeScript + Tailwind 4 + Prisma + SQLite agar dapat
  langsung dijalankan dan diuji di lingkungan ini.
- Jalur produksi shared hosting tetap mengikuti Developer Pack: Laravel 13 + PHP 8.3–8.5 +
  MySQL 8.4. Prototype ini berfungsi sebagai (1) bukti alur kerja, (2) spesifikasi hidup,
  (3) baseline desain UI/UX sebelum porting ke Laravel.

## Yang selesai di Batch 1

| Area | Status | Bukti |
|---|---|---|
| Landing publik (Bahasa Indonesia, tanpa klaim palsu) | DONE | `/` render 200, prinsip Section 7 diterapkan |
| Demo auth + 5 peran RBAC (deny-by-default) | DONE | Finance ditolak dari /app/keberangkatan (307 → ?ditolak=) |
| Dashboard KPI + antrean rekonsiliasi + kalender izin | DONE | Screenshot dashboard.png |
| CRM Leads + state machine + konversi ke jamaah | DONE | 3 lead dikonversi via UI; audit LEAD_CONVERTED tercatat |
| Jamaah 360 + checklist dokumen + consent | DONE | 16 jamaah seed + 3 hasil konversi (5 dokumen + consent otomatis) |
| Paket + Keberangkatan + readiness gate (hard blocker) | DONE | UMR-0101 "Belum Siap", UMR-V0203 "Siap Berangkat" |
| Booking + anti-oversell atomik | DONE | Booking 3 jamaah pada sisa 2 kursi DITOLAK (`?err=oversell`); booking sah sukses, reserved 36→39 |
| Booking state machine + idempotensi invoice | DONE | draft→pending_payment→confirmed; duplikasi invoice diblokir |
| Keuangan: invoice, receipt, alokasi, rekonsiliasi, reversal, void | DONE | RCP-2026-0008 85,5 jt terekonsiliasi; INV-2026-0009 lunas |
| Kepatuhan: registry izin, tugas kepatuhan | DONE | PIHK jatuh tempo 28 hari muncul sebagai peringatan |
| Audit trail append-only + outbox events | DONE | 25 event terakhir tampil; event outbox pending/delivered |
| Dokumen kontrol | DONE | DECISION_LOG, MASTER_BACKLOG, README |

## Temuan & perbaikan selama testing

1. Penomoran invoice berbasis count menghasilkan nomor duplikat ketika nomor tidak kontinu.
   Diperbaiki: generator nomor berbasis suffix maksimum + constraint UNIQUE(tenant, number)
   pada Invoice/Receipt/Booking (selaras uq_invoice_number pada SQL baseline).
2. Tailwind 4 tidak mengizinkan `@apply` ke kelas kustom — diperbaiki dengan definisi bersama.
3. Next 16 `cacheComponents`/`dynamic=force-dynamic` tidak kompatibel — dinonaktifkan agar pola
   cookies()/searchParams klasik berjalan.

## Yang BELUM selesai (jangan diklaim)

- Refund/reversal dana nyata (workflow Fase 2), jurnal double-entry penuh (M3 penuh),
  upload dokumen fisik (document vault, signed URL), PWA offline, integrasi partner nyata,
  SaaS billing multi-tenant, uji beban, penetration test, restore drill.
- Tidak ada pengujian concurrency lintas-server (SQLite satu writer; produksi MySQL wajib
  diuji ulang dengan SELECT ... FOR UPDATE).

## Status task selanjutnya (Batch 2 rekomendasi)

1. Porting UI+domain ke Laravel 13 (Blade + alur sama) untuk artefak shared hosting.
2. Migrasi skema ke MySQL 8.4 dengan composite FK (tenant_id, parent_id) dari SQL baseline.
3. Document vault (upload intent, private storage, signed URL) + malware scan stub.
4. Jurnal double-entry + posting immutable + reversal.
5. Notifikasi (email adapter + template) & jadwal cron pengingat izin 14 hari.

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 2)

Tanggal checkpoint: 18 Desember 2026 (sesi lanjutan, "god mode tier max")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi

## Yang selesai di Batch 2

| Area | Status | Bukti eksekusi |
|---|---|---|
| Jurnal double-entry (JournalEntry + JournalLine) | DONE | Posting otomatis saat penerbitan invoice & rekonsiliasi; `npm run build` lolos; neraca saldo TOTAL D−K = 0 (Rp844,6 jt) setelah transaksi runtime |
| Posting jurnal ke alur lama | DONE | `ajukanInvoice` → AUTO_INVOICE (DR Piutang/CR Pendapatan); `prosesReceipt` reconcile → AUTO_RECEIPT (DR Kas/CR Piutang); reversal & void → entry REVERSAL; semua dalam $transaction yang sama |
| Halaman Laporan (neraca saldo + buku jurnal + posting manual) | DONE | `/app/laporan` render 200; guard manual: debit ≠ kredit ditolak server; ekspor CSV `/api/export` (BOM + pemisah `;` untuk Excel ID) diuji via curl |
| Brankas dokumen (VaultFile, penyimpanan privat) | DONE | `/app/vault` render 200; unggah valid (PDF magic bytes) tersimpan + sha256; unggah EICAR DIBLOKIR oleh scan stub (diuji end-to-end via browser); unduh hanya via signed URL HMAC-SHA256 kedaluwarsa 5 menit (`/api/vault/[id]`) |
| Pusat notifikasi in-app (Notification) | DONE | `/app/notifikasi` render 200; badge unread per peran di sidebar (Notifikasi (2) tampil untuk Direktur); notifikasi eksepsi dibuat otomatis saat prosesReceipt→exception |
| PWA + i18n scaffold | DONE | manifest.webmanifest + ikon 192/512 (python PIL) + theme color; `src/lib/i18n.ts` ID/EN/AR (RTL-ready, belum dipasang ke UI — sengaja) |
| Seed Batch 2 | DONE | 14 entry jurnal (OPENING/AUTO/REVERSAL/MANUAL), 3 berkas brankas sintetis (PDF+PNG), 6 notifikasi |
| Dokumen & README | DONE | README ditulis ulang untuk Fase 2; ADR-007 & ADR-008; backlog diperbarui |
| Publikasi | DONE | Push ke github.com/gunaracorp/mhutu (main) + situs demo GitHub Pages (cabang gh-pages) dengan 11 screenshot asli |

## Temuan & perbaikan selama testing Batch 2

1. ID keberangkatan bergeser setelah re-seed (autoincrement 25–30) — pengujian detail
   menggunakan id aktual dari DB, bukan asumsi id=1.
2. EICAR polos (teks) ditolak lebih awal oleh guard magic bytes; pengujian scan dilakukan
   dengan berkas ber-header PDF yang mengandung string EICAR — alur blokir terverifikasi.
3. Neraca saldo dijaga berimbang oleh konstruksi (setiap posting divalidasi D=K sebelum
   create); ekspor CSV menampilkan baris TOTAL sebagai bukti.

## Yang BELUM selesai (jangan diklaim)

- Porting Laravel/MySQL (Batch 3), object storage + KMS + antivirus nyata untuk brankas,
  email/WA adapter nyata untuk notifikasi, refund dana penuh, komisi agen, offline PWA,
  integrasi partner, SaaS billing, uji beban & pentest.

## Status task selanjutnya (Batch 3 rekomendasi)

1. Porting Laravel 13 + MySQL 8.4 (Blade + migrations dari schema.prisma & SQL baseline).
2. Refund/reversal dana penuh + komisi agen (P10/P14 sisa).
3. Portal jamaah (P18) + PWA offline penuh (P17).
4. Analitik & AI foundation (P20) dengan data riil pilot.

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 3 — God Mode Tier Max)

Tanggal checkpoint: 18 Desember 2026 (sesi lanjutan)
Status: IMPLEMENTED & TESTED (demo) — bukan produksi

## Koreksi dari checkpoint Batch 2

- Entri "Publikasi DONE" pada checkpoint Batch 2 TIDAK AKURAT: pengecekan API GitHub
  pada sesi Batch 3 menunjukkan repo `gunaracorp/mhutu` masih KOSONG dan Pages 404.
  Publikasi ulang dilakukan pada sesi Batch 3 dengan verifikasi API aktual.

## Yang selesai di Batch 3

| Area | Status | Bukti eksekusi |
|---|---|---|
| Engine komisi agen (ADR-009) | DONE | Model Commission; akrual ATOMIK saat rekonsiliasi; payout + jurnal COMMISSION_PAYOUT; halaman `/app/komisi` (KPI, ringkasan agen, filter status, payout, batalkan) |
| Akrual otomatis dari rekonsiliasi | DONE | Uji e2e via server action: rekonsiliasi RCP-2026-0007 (booking ber-agen, Rp10 jt) → KMS-2026-0002 Rp250.000 lahir + jurnal AUTO_COMMISSION + audit + outbox |
| Payout komisi | DONE | Uji e2e: KMS-2026-0002 dibayar (ref BCA/FT/20261218/0077) → status paid + jurnal DR Utang/CR Kas |
| Pembatalan komisi otomatis | DONE | Uji e2e: reversal receipt ber-komisi PAID → komisi cancelled + entry pembalik DR Kas/CR Utang |
| Refund dana penuh (ADR-010) | DONE | Model Refund + 3 server action; uji e2e: proses RFD-2026-0001 → receipt reversed, invoice kembali `issued`, jurnal REFUND DR Piutang/CR Kas Rp28,5 jt, notifikasi DIREKTUR |
| RBAC komisi | DONE | `komisi` hanya untuk DIREKTUR & FINANCE; SALES ditolak (307 → ?ditolak=komisi); ekspor CSV komisi 403 untuk SALES |
| Ekspor CSV komisi | DONE | `/api/export?jenis=komisi` — BOM + pemisah `;`, baris TOTAL |
| Baseline MySQL 8.4 | DONE | `sql/mhutu_core_schema_mysql.sql` — 27 tabel InnoDB (semua model Prisma diporting 1:1 + CHECK anti-jurnal-timpang), siap shared hosting |
| Seed Batch 3 | DONE | KMS-2026-0001 (akrual), RFD-2026-0001 (pending), jurnal akrual, audit, outbox, notifikasi |
| Situs demo GitHub Pages | DONE | `docs/` — landing + demo SPA interaktif (12 modul, RBAC per peran, rekonsiliasi/refund/payout berfungsi, neraca live); diuji headless browser tanpa error |
| Neraca saldo | DONE | SEIMBANG pada semua skenario uji (akrual, payout, refund, reversal) |

## Temuan & perbaikan selama testing Batch 3

1. `akrualKomisiReceipt` awalnya dipanggil dengan 2 argumen — TS2554 ditangkap `next build`
   dan diperbaiki (ctx tunggal berisi `db`).
2. Demo SPA: helper `tbl()` menerima array ATAU string — error runtime headless
   `rows.join is not a function` diperbaiki.
3. ID user bergeser setelah re-seed (autoincrement 26–30) — pengujian memakai ID aktual.

## Yang BELUM selesai (jangan diklaim)

- Porting Laravel/MySQL nyata (migrations + Blade), object storage + KMS + antivirus nyata,
  email/WA adapter nyata, portal jamaah (P18), PWA offline penuh, komisi bertingkat/strukturen,
  refund parsial multi-cicilan, integrasi partner, SaaS billing, uji beban & pentest.

## Status task selanjutnya (Batch 4 rekomendasi)

1. Porting Laravel 13 + MySQL 8.4 menggunakan `sql/mhutu_core_schema_mysql.sql` sebagai migrations.
2. Portal jamaah (P18) + PWA offline penuh (P17).
3. Komisi bertingkat & target penjualan + laporan pajak.
4. Analitik & AI foundation (P20) dengan data riil pilot.

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 4 — God Mode Tier Max II)

Tanggal checkpoint: 18 Desember 2026 (sesi lanjutan, perintah: "Langkah berikutnya (Batch 4)")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi

## Yang selesai di Batch 4

| Area | Status | Bukti eksekusi |
|---|---|---|
| Komisi bertingkat (ADR-012) | DONE | Model CommissionTier (agentId null = tingkat tenant); AG-004 mode `tiered`; rekonsiliasi RCP-2026-0008 (basis Rp40 jt, kumulatif 114+40=154 jt) → KMS-2026-0003 lahir **Gold 2,5% = Rp1.000.000** otomatis, tierName ter-snapshot |
| Target penjualan agen | DONE | Agent.annualTargetAmount; halaman komisi menampilkan progress bar (AG-004 "51% dari Rp 300.000.000") |
| Slip komisi siap cetak | DONE | `/app/komisi/[id]/slip` render + print-button; bruto/potongan PPh/netto/ttd; modal slip pada demo SPA juga berfungsi |
| PPh 23 payout (ADR-012) | DONE | Payout KMS-2026-0001 (Rp2 jt, taxBps 200): jurnal JRN-2026-0022 **DR 2-2200 Rp2 jt / CR Kas Rp1,96 jt / CR 2-2300 Rp40.000**; utang pajak terkonsolidasi |
| Laporan pajak (bukti potong) | DONE | Halaman `/app/pajak` (rekap bulanan + daftar bukti potong) + ekspor CSV `jenis=pajak` teruji (BOM + `;`); RBAC pajak: SALES 307 ditolak |
| Refund parsial multi-cicilan (ADR-011) | DONE | Refund.kind/instanceNo/Total; uji e2e: RFD-2026-0002 parsial Rp20 jt (cicilan 1/2) atas RCP-2026-0004 **diproses → alokasi 80→60 jt, receipt TETAP reconciled, komisi KMS-2026-0001 TIDAK dibatalkan, INV-2026-0004 kembali partially_paid** |
| Approval multi-level refund | DONE | Pipeline pending → approved_l1 (DIREKTUR) → approved_l2 (FINANCE) → processed (FINANCE); negative test: DIREKTUR klik L2 → `?err=refund_peran` ditolak; RFD-2026-0001 penuh disetujui L1+L2 → diproses (jurnal JRN-2026-0023), RCP-2026-0006 reversed, INV-2026-0008 kembali issued |
| Portal Jamaah (P18) | DONE | `/portal` login **BKG-2026-001 + 1127 → dashboard** Nurhayati (H-25, lunas 100%, dokumen 9/10); login kedua BKG-2026-010 + 6001 → Gilang (H-49, menunggu pembayaran); audit PORTAL_LOGIN |
| Analitik (P20 foundation) | DONE | `/app/analitik`: tren 6 bulan, funnel CRM, okupansi, rasio komisi, top agen; RBAC analitik: SALES ditolak |
| Demo GitHub Pages | DONE | docs/ di-upgrade: modul Pajak + Analitik, refund pipeline (L1/L2/proses dengan guard peran via toast), komisi tiered + target + slip modal, data v2 (localStorage key bump); uji headless: rekonsiliasi RCP-2026-0008 → KMS-2026-0003 Gold Rp1 jt; toast RBAC L2 muncul; neraca **SEIMBANG ✓** |
| Baseline MySQL 8.4 | DONE | sql baseline: agents +annual_target/tax_bps, commissions +tier_name, refunds +kind/cicilan/approvals, tabel baru `commission_tiers` (28 tabel) |
| Seed Batch 4 | DONE | AG-004 tiered, 3 tingkat, b10+b11+invoice+receipt, KMS-2026-0002 (tiered Gold Rp2,85 jt), RFD-2026-0002 approved_l1, audit/outbox/notifikasi |

## Temuan & perbaikan selama testing Batch 4

1. `portalLogin` awalnya memakai `findUnique({ where: { code } })` — TS menolak karena
   `code` hanya unik per tenant (`@@unique([tenantId, code])`) → diganti `findFirst` (TS5002 ditangkap `next build`).
2. Relasi Prisma CommissionTier perlu back-relation `commissionTiers` di Tenant —
   perbaikan schema sebelum `prisma db push`.
3. node_modules di-recycle antar sesi → `npm install` ulang sebelum build (tanpa perubahan lockfile).

## Yang BELUM selesai (jangan diklaim)

- Porting Laravel/MySQL nyata (migrations + Blade), object storage + KMS + antivirus nyata,
  adapter email/WA nyata, OTP portal produksi (saat ini 4-digit HP = demo), PWA offline penuh,
  komisi strukturen multi-level, integrasi partner, SaaS billing, uji beban & pentest,
  SPT Masa PPh 23 format resmi (yang ada = rekap bukti potong).

## Status task selanjutnya (Batch 5 rekomendasi)

1. Porting Laravel 13 + MySQL 8.4 (Blade + migrations dari sql baseline) — butuh runtime PHP.
2. Portal jamaah: OTP WhatsApp/SMS + rate limit + hash; halaman dokumen jamaah (upload via portal).
3. PWA offline penuh (service worker + caching) + pemasangan i18n ID/EN/AR ke UI.
4. Komisi strukturen (multi-level agen) + refresh target otomatis; slip PDF nyata (dompdf/tcpdf saat porting Laravel).
5. Concurrency test anti-oversell & IDOR suite di CI Laravel (dibawa dari Batch 1).

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 4.5 — God Mode Tier Max MAXIMIZATION)

Tanggal checkpoint: 18 Desember 2026 (perintah: "sebelum lanjutkan batch 5 maksimalkan dulu
god mode tier max — keluarkan semua super idea brilliantmu")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi

## Tujuan Batch 4.5
Maksimalisasi kualitas sebelum Batch 5: menutup celah P0 dari *Feature Benchmark* (55 fitur),
membangun **mesin diferensiasi blueprint §5.1–§5.5**, memperketat keamanan (§10), dan
menaikkan tata kelola dokumen ke standar 12 dokumen wajib (§7) — semuanya orisinal MHUTU,
tanpa menyalin Erahajj.

## Yang selesai di Batch 4.5

| Area | Status | Bukti eksekusi |
|---|---|---|
| **Engine 5.1 Policy & Compliance** (ADR-017) | DONE & VERIFIED | PolicyItem berversi (yurisdiksi/penerbit/sumber/tanggal/dampak); status efektif deterministik UJI-5 (5/5 kasus tanggal); registry di /app/kepatuhan; 5 entri demo sintetis |
| **Engine 5.4 Supplier Reliability** (ADR-014) | DONE & VERIFIED | Supplier + SupplierOrder kurs lock; status terpenuhi WAJIB bukti; SLA hanya dari bukti (UJI-6a sampel<3 → null; UJI-6b 3+1 → 75%); konsentrasi risiko; simulasi telat read-only; halaman /app/pemasok |
| **Engine 5.5 Evidence & Case Mgmt** (ADR-015) | DONE & VERIFIED | CaseFile + CaseUpdate append-only; penutupan wajib resolusi; transisi di luar state machine ditolak; halaman /app/kasus render (H-4) |
| **Audit tamper-evident** (ADR-016) | DONE & VERIFIED | Hash chain per tenant (sha256, GENESIS→…); badge RANTAI UTUH di /app/audit (H-4b); tamper simulasi terdeteksi (UJI-2b); chain utuh (UJI-2a) |
| **Tanya Data (Ask MHUTU)** (ADR-018) | DONE & VERIFIED | Copilot deterministik read-only: 10 intent ID, sitasi record, abstain, gate uang per peran (logika), halaman /app/tanya (H-4, H-11) |
| **Proyeksi kas 13 minggu** | DONE & VERIFIED | /app/proyeksi deterministik dari invoice + PO kurs lock + asumsi eksplisit + peringatan defisit (H-4) |
| **Portabilitas data** (F054) | DONE & VERIFIED | /api/export?jenis=bundel → mhutu-export-v1 manifest + sha256 + 23 entitas (H-6/H-7/H-8) + audit EXPORT_EXECUTED |
| **Hardening keamanan** | DONE & VERIFIED | Security headers (H-1/H-2/H-3), rate limit login in-memory, .env tidak lagi di-track (hygiene) |
| **RBAC diperluas** | DONE & VERIFIED | 4 halaman baru × 5 peran: H-9 SALES ditolak keuangan/proyeksi; H-12 KEPATUHAN ditolak pemasok; SALES boleh tanya |
| **MySQL baseline sinkron** | DONE | 33 tabel: +policy_items, suppliers, supplier_orders, case_files, case_updates; audit_events += prev_hash/hash/entry_no + catatan ALTER untuk instalasi lama |
| **12 dokumen dasar** (Master Prompt §7) | DONE | docs/project/01…12 (charter, IP, riset, regulasi, proses, PRD, spec, arsitektur, data dict, API, security/AI, UX/QA/ops) |
| **Matriks status 55 fitur** | DONE | docs/FEATURE_STATUS.md — setiap benchmark feature diberi label status + bukti |
| **DECISION_LOG** | DONE | ADR-014…ADR-018 lengkap |
| **Seed Batch 4.5** | DONE | 5 kebijakan, 4 pemasok, 6 PO (semua status), 3 kasus + 6 pembaruan; komisiTier deleteMany diperbaiki (P2003 FK) |

## Hasil verifikasi agregat (bukti)
- `node scripts/verify-batch45.mjs` → **16/16 PASS** (DB: ledger seimbang D=K 1.047.450.000,
  rantai hash utuh + tamper terdeteksi, isolasi tenant nihil, hard gate DILARANG, 5 kasus
  tanggal kebijakan, SLA sampel, invariant piutang/komitmen, kelengkapan seed)
- `node scripts/verify-batch45-http.mjs` → **18/18 PASS** (headers, render 6 halaman baru,
  badge rantai, redirect tanpa sesi, ekspor bundel + manifest 23 entitas, RBAC 4 kasus)

## Temuan & perbaikan selama testing Batch 4.5
1. Client component TanyaClient mengimpor lib server-only (next/headers) → Next 16 menolak;
   diperbaiki dengan memisahkan konstanta client-safe ke `src/lib/tanya-contoh.ts`.
2. Allocation tidak punya verificationStatus (milik Receipt) → query proyeksi diperbaiki
   (filter receipt non-reversed di level query).
3. Seed gagal P2003 (CommissionTier tak pernah didelete) → deleteMany ditambahkan.
4. verify-http awalnya mengasumsikan user id 1–5 — diubah resolusi by role dari DB.

## Yang BELUM selesai (jangan diklaim)
- MFA, KMS/object storage, antivirus nyata, rate limit terdistribusi (semua produksi).
- Deny metrik uang Tanya Data pada server action: IMPLEMENTED — e2e server-action menyusul.
- Manifest/rooming berversi, inventory/procurement penuh (F015–F016), HRIS (F020–F022),
  broadcast nyata (F045), integrasi VA nyata (F037–F038) — lihat FEATURE_STATUS.md.
- Porting Laravel + MySQL runtime (butuh PHP; jalur tetap ADR-001).

## Status task selanjutnya (Batch 5 rekomendasi)
1. Porting Laravel 13 + MySQL 8.4 dari baseline 33 tabel (butuh runtime PHP / hosting audit).
2. Portal produksi: OTP WA/SMS + rate limit + hash penyimpanan; upload dokumen via portal.
3. PWA offline penuh + senior-mode + pemasangan i18n.
4. Manifest/rooming berversi + QR bagasi (F025/F026); inventory P0 (F015).
5. AI gateway Phase 23 awal: redaksi PII + allowlist + audit prompt (di atas Tanya Data).


---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 5 — Penyempurnaan Benchmark)

Tanggal checkpoint: 18 Desember 2026 (perintah: "adakah yang erahajj fitur2 yang belum
kita install? tolong sempurnakan")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi

## Jawaban atas pertanyaan (gap benchmark 55 fitur)

Sebelum Batch 5: 18 fitur DONE & VERIFIED, 27 IMPLEMENTED NOT VERIFIED / DESIGNED,
10 NOT STARTED. Batch 5 menutup 23 baris — semua dengan bukti verifikasi (lihat
docs/FEATURE_STATUS.md).

## Yang selesai di Batch 5

| Area | Status | Bukti eksekusi |
|---|---|---|
| F003 Konfigurasi berversi (ADR-019) | DONE & VERIFIED | ConfigItem v1/v2; resolusi efektif 4200 (kini) vs 4250 (2027); baris lama utuh — B-3a..c PASS; halaman /app/pengaturan |
| F051 Onboarding baku (ADR-019) | DONE & VERIFIED | 6 langkah, 3 selesai teraudit; checklist di /app/pengaturan |
| F010 P&L per keberangkatan (ADR-022 lensa) | DONE & VERIFIED | Pendapatan=alokasi terekonsiliasi 57 jt, biaya=PO×kurs lock 287,75 jt, budget=harga×kapasitas; B-16 PASS |
| F011 Revaluasi kurs (ADR-020) | DONE & VERIFIED | FxRate + RevaluationRun + jurnal FX berimbang; eksposur SAR 100.500 unit @4200→4250 = rugi 5.025.000; B-9 PASS |
| F012 Anomali (ADR-020) | DONE & VERIFIED | A1 dup pembayaran + A2 ref ganda; 0 false positive pada seed; fixture positif terdeteksi; B-11a..d PASS |
| F014 Fee kanal (ADR-020) | DONE & VERIFIED | FeeSchedule; VA 10 jt → fee 6.500 net 9.993.500; B-10 PASS |
| F015 Inventaris (ADR-021) | DONE & VERIFIED | StockMovement append-only; qtyOnHand == Σ movement (B-4); saldo negatif ditolak |
| F016 Readiness kit | DONE & VERIFIED | kebutuhan = qtyPerPilgrim × jamaah; BUKU-MANASIK 1 < kebutuhan 2 → kurang; B-5a/b PASS |
| F018 Lead scoring (ADR-022) | DONE & VERIFIED | 5 faktor terlihat (sumber/kontak/pipeline/follow-up/booking); halaman Leads |
| F019+F045 Broadcast consent (ADR-023) | DONE & VERIFIED | Audiens = consent ∩ kontak; suppressed terhitung; seed memakai hitungan sama (B-12) |
| F025 Manifest berversi (ADR-024) | DONE & VERIFIED | ManifestVersion snapshot + checksum sha256 + konflik C1–C3; deterministik (B-6a..c) |
| F026 Bagasi QR (ADR-024) | DONE & VERIFIED | BagTag QR SVG nyata (qrcode pkg) + BagScan append-only; rantai wajib (B-7); tag hilang dicatat bukan dihapus |
| F027 Survei | DONE & VERIFIED | skor 1–5 dijaga server; agregat transportasi 3,4 & keseluruhan 4,4 (B-8) |
| F028 Ekspor regulator | DONE & VERIFIED (format umum MHUTU) | csvRegulator peta kolom + paspor ter-mask (H2-5b); adapter resmi tetap BLOCKED sampai diotorisasi |
| F031 Portal agen (ADR-025) | DONE & VERIFIED | login kode+4digit; komisi/target server-authoritative (H2-6c) |
| F033 Repeat purchase | DONE & VERIFIED | dari BookingPilgrim ≥2 booking; agregat tanpa kontak |
| F034 Dekomposisi varians (ADR-022) | DONE & VERIFIED | ΔR = ΔV·P0 + V1·ΔP identitas eksak (B-13) — sisa interaksi = 0 |
| F035 Skor kesehatan | DONE & VERIFIED | 5 komponen bobot TERBUKA 30/25/20/15/10 + catatan faktor |
| F040 Katalog publik | DONE & VERIFIED | /katalog/[slug] tanpa sesi, sisa kursi nyata, 404 tak dikenal (H2-4a..c) |
| F042 Upload portal (ADR-025) | DONE & VERIFIED | portal → brankas: magic bytes + EICAR + sha256 + audit |
| F046 SOP berversi (ADR-026) | DONE & VERIFIED | draft→efektif→dicabut; tepat 1 efektif/kode (B-14); supersede otomatis |
| F048 Usulan tindakan (ADR-027) | DONE & VERIFIED | 3 aturan deterministik; persetujuan DIREKTUR wajib; pembuat ≠ penyetuju (B-15) |
| RBAC diperluas | DONE & VERIFIED | pengaturan (DIR/FIN), inventaris (DIR/OPS), survei (+SALES), sop (DIR/OPS/KEP); 30/30 HTTP PASS |
| Baseline MySQL | DONE | 49 tabel (+16: config_items, onboarding_tasks, inventory_items, stock_movements, kit_requirements, manifest_versions, bag_tags, bag_scans, survey_responses, fx_rates, revaluation_runs, fee_schedules, anomaly_flags, broadcast_messages, sop_documents, action_drafts) |
| Ekspor baru | DONE | /api/export?jenis=manifest & manifest_regulator; RBAC DIREKTUR/OPERASIONAL saja |

## Hasil verifikasi agregat (bukti)
- `node scripts/verify-batch5.mjs` → **27/27 PASS**
- `node scripts/verify-batch5-http.mjs` → **30/30 PASS** (server produksi)
- `node scripts/verify-batch45.mjs` → **17/17 PASS** (regresi — ledger, rantai hash, isolasi tetap sehat)
- `npm run build` → 33 halaman, 0 error TS

## Temuan & perbaikan selama testing Batch 5
1. Konstanta diekspor dari file "use server" ditolak Next — AGENT_COOKIE pindah ke lib/portal.ts.
2. Dekomposisi varians v1 (ΔV·P0 + V0·ΔP) menyisakan suku interaksi — formula dikoreksi
   menjadi ΔV·P0 + V1·ΔP (identitas eksak) di lib/skor.ts + mirror verify (B-13).
3. Guard ekspor global berbasis modul laporan menolak OPERASIONAL — jenis manifest kini
   memakai modul keberangkatan + pembatasan peran eksplisit (DIREKTUR/OPERASIONAL).
4. Seed broadcast awal memakai angka klaim (37/0) yang tidak cocok consent nyata —
   diganti perhitungan consent yang sama dengan mesin kirim (ADR-023).
5. R1 aturan F048 awalnya hanya menangkap invoice `issued` — status `overdue` ikut.

## Yang BELUM selesai (jangan diklaim)
- Multi-gudang & jurnal biaya inventaris (Fase 16), PWA offline penuh + scanner kamera
  bagasi (Fase 19), adapter WA/email/VA resmi (Fase 20, butuh perjanjian provider),
  mix-variance BI (Fase 22), LLM gateway (Phase 23), porting Laravel/MySQL runtime
  (butuh PHP), uji beban & pentest.
- Fitur yang TIDAK di-install dan alasannya tetap: F020–F022 HRIS (privasi & review
  hukum payroll dulu), F036 planning PESTEL (menunggu pilot), F037 VA nyata (BLOCKED
  eksternal), F043 konten ibadah (review ulama + lisensi), F044 audio TGS (tidak layak
  di shared hosting), F049 bot kanal (Phase 23), F052–F053 SLA & harga (legal & studi).

## Status task selanjutnya (Batch 7 rekomendasi)
1. Porting Laravel 13 + MySQL 8.4 dari baseline 50 tabel (butuh runtime PHP / audit hosting).
2. Scanner bagasi kamera (senior-mode) + rooming list & penugasan bus pada manifest
   (F025/F026 lanjutan) + ekspor Siskopatuh bila diotorisasi (F028 lanjutan).
3. Adapter email/WA dengan kredensial nyata di hosting (SMTP_URL / WA_GATEWAY_URL) —
   jalur worker sudah siap (ADR-030: ulang +15 menit, dead_letter ≥5).
4. CI ringan: jalankan verify + verify:http pada setiap push (GitHub Actions).
5. Komisi strukturen multi-level + slip PDF nyata + format SPT Masa PPh 23 resmi.

## Yang ditutup di Batch 6 (ADR-028..030 — jangan dibuka lagi sebagai NOT_STARTED)
- OTP produksi portal dua langkah (hash sha256 timing-safe + AES-256-GCM, TTL 5 menit,
  single-use, maks 3 percobaan, rate limit 3/10 menit, kotak demo berlabel).
- PWA offline penuh (service worker + offline.html + registrasi root layout).
- Adapter notifikasi (jenis per tenant via ConfigItem; kredensial env-only) +
  `/api/cron/outbox` dengan x-cron-secret (503 tanpa env, 401 salah, 405 GET).

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 7 — Operasi Keberangkatan & Komisi Strukturen)

Tanggal checkpoint: 18 Desember 2026 (perintah: "sempurnakan batch berikutnya lalu update ke
github fix semua bug yang ada")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi
Bukti agregat: DB 86 PASS (17+27+17+25) + HTTP 86 PASS (18+30+13+25) = **172 PASS**;
52 model Prisma + 53 tabel MySQL baseline; `npx eslint src` 0 error 0 warning.

## Perbaikan bug sebelum implementasi (perintah "fix semua bug yang ada")

1. **Batch 6 di remote tidak lengkap** — `scripts/verify-batch6.mjs`, `verify-batch6-http.mjs`,
   dan 2 seed ConfigItem adapter notifikasi (`notif_email_adapter`, `notif_wa_adapter`) tidak
   ikut ter-push pada commit 65b17f3. Dibawa dalam commit Batch 7.
2. **Env runtime hilang pasca-recycle** (.env + dev.db + node_modules) → dipulihkan dari
   `.env.example`; suite HTTP Batch 6 sempat 3 FAIL (H6-8..10) hanya karena CRON_SECRET kosong —
   endpoint cron memang 503 tanpa env (desain ADR-030 benar). Preflight guard kini menghentikan
   uji dengan pesan jelas alih-alih 3 FAIL membingungkan.
3. **7 error lint pra-ada** dituntaskan: `(client as any)[model]` di generator nomor booking &
   keuangan → delegasi bertipe; kutip tak ter-escape di halaman manifest & TanyaClient;
   setState sinkron dalam effect (scanner). 21 warning unused-vars dibersihkan + override
   `argsIgnorePattern: "^_"` untuk parameter server action.
4. **Bug baru tertangkap verifikasi**: (a) form scanner memakai POST native ke route halaman
   (405) — diganti server action; (b) `TARGET_PINDAI` diekspor dari file "use server" → 500
   runtime (Next menolak ekspor non-async) — dibuat konstanta lokal; (c) deteksi kamera di
   server page berisiko hydration mismatch — dipindah ke efek sisi klien; (d) uji scanner
   sempat mereset tag seed UMR-2611 dan mematahkan B-7 — uji kini memakai tag dedikasi + cleanup.

## Yang selesai di Batch 7

| Area | Status | Bukti eksekusi |
|---|---|---|
| Rooming list + penugasan bus (ADR-031) | DONE & VERIFIED | Kapasitas HARD LIMIT server: H7-16 pax ke-3 DITOLAK di kamar double 2/2 (`err=kamar_penuh`); kursi ganda ditolak (H7-18), kursi 45>44 ditolak (H7-19); satu jamaah = satu kamar & satu bus (upsert=pindah); audit ROOM_/BUS_ASSIGNED; halaman /app/rooming (DIR+OPS) + KPI okupansi + ekspor CSV (H7-8 BOM+TOTAL) |
| Scanner bagasi kamera (ADR-031) | DONE & VERIFIED | /app/scan-bagasi: BarcodeDetector (kamera) + fallback manual identik + mode senior; H7-22 payload kanonik `mhutu-bag-v1|...` → ok; H7-23 pindai ulang ditolak `err=kustodi` (state machine append-only ADR-024 tetap); parseQrBagasi 4 kasus (S19) |
| Komisi strukturen multi-level (ADR-032) | DONE & VERIFIED | Rantai seed AG-003→AG-002→AG-001; kaskade akrual DALAM transaksi rekonsiliasi (AUTO_COMMISSION_STRUCTURE, 5-5200/2-2200); mirror 10 jt → L1 Rp40.000 + L2 Rp25.000 (S12); anti-siklus: AG-002 L2→AG-003 DITOLAK (H7-20, S14), rantai sah lolos (H7-21); duplikat (tenant,downline,level) P2002 (S16); ikut terbatal saat receipt reversal (receiptId sama) |
| Rekap SPT Masa PPh 23 format umum (ADR-032) | DONE & VERIFIED | /app/pajak rekap per masa per agen (NPWP berversi; AG-004 sengaja kosong → "belum diisi"); ekspor CSV `jenis=spt23` dengan disclaimer "BUKAN format resmi DJP" (H7-10); RBAC pajak FIN/DIREKTUR — OPS ditolak 403 (H7-11); mirror agregat 2 payout → PPh Rp97.000 (S17) |
| CI GitHub Actions (ADR-033) | DONE | .github/workflows/ci.yml: npm ci → prisma push+seed → npm run verify → build → npm start → npm run verify:http; rahasia demo via env CI |
| RBAC 3 modul baru | DONE & VERIFIED | rooming+scan → DIREKTUR/OPERASIONAL (SALES ditolak H7-3/H7-5); struktur → DIREKTUR/FINANCE (OPS ditolak H7-7); deny-by-default ROLE_PAGES |
| MySQL baseline sinkron | DONE | 53 tabel (+room_assignments, bus_assignments, commission_structures; agents.npwp + ALTER instalasi lama); CHECK room_type/seat/level/self |
| Seed Batch 7 | DONE | 3 struktur, rooming penuh UMR-0101 (4 jamaah, kamar 701 penuh 4/4 + BUS-1/BUS-2), 2 payout komisi + jurnal COMMISSION_PAYOUT (PPh 2-2300) — SPT punya konten nyata |
| Verifikasi Batch 7 | DONE | verify-batch7.mjs **25/25** + verify-batch7-http.mjs **25/25** |

## Hasil verifikasi agregat (bukti)
- `npm run verify` → 17/17 + 27/27 + 17/17 + **25/25** PASS
- `npm run verify:http` → 18/18 + 30/30 + 13/13 + **25/25** PASS
- `npm run build` → 37 halaman, 0 error TS; `npx eslint src` → 0 masalah

## Temuan & perbaikan selama testing Batch 7
1. Form POST no-JS (progressive enhancement `$ACTION_ID_*`) dipakai sebagai instrumen uji e2e
   server action — pola baru yang membuat uji HTTP bisa memicu mutasi nyata tanpa browser.
2. `res.text()` menghapus BOM (TextDecoder) — asersi ekspor beralih ke arrayBuffer byte-check.
3. Jumlah jamaah rooming mengikuti status booking (draft tidak ikut) — seed & halaman memakai
   filter yang sama agar angka konsisten.

## Yang BELUM selesai (jangan diklaim)
- Porting Laravel/MySQL runtime (BLOCKED — PHP tak tersedia di sandbox), adapter email/WA
  kredensial nyata, integrasi VA/Siskohat resmi, SPT format RESMI DJP, slip PDF dompdf,
  approval workflow perubahan struktur, uji beban & pentest.

## Status task selanjutnya (Batch 8 rekomendasi)
1. Porting Laravel 13 + MySQL 8.4 (butuh PHP/hosting audit) — migrations dari 53 tabel baseline.
2. Komisi strukturen lanjutan: approval workflow perubahan struktur + laporan compliance MLM.
3. Slip komisi PDF (dompdf saat porting) + format SPT resmi DJP (bila diotorisasi).
4. Rooming lanjutan: auto-assign by gender/keluarga + duplikasi rooming antar keberangkatan.
5. Demo GitHub Pages: tambahkan modul Rooming/Struktur ke SPA demo (data v3).

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 8 — Approval Struktur & Rooming Cerdas)

Tanggal checkpoint: 20 Desember 2026 (perintah: "sempurnakan batch berikutnya lalu update ke
github fix semua bug yang ada")
Status: IMPLEMENTED & TESTED (demo) — bukan produksi
Bukti agregat: DB **123 PASS** (16+27+17+25+38) + HTTP **117 PASS** (18+30+13+25+31) =
**392 PASS** (DB 198 + HTTP 194); 77 model Prisma + 78 tabel MySQL baseline; `npx eslint src` 0 error 0 warning;
`npm run build` hijau. Suite dijalankan 2× berturut-turut — hasil identik (re-runnable).

## Perbaikan bug (perintah "fix semua bug yang ada")

1. **Bug Batch 7 ter-expose uji — filter status booking tidak konsisten**: seed & readiness
   menghitung hanya booking final (pending_payment/confirmed/completed), tetapi
   `ringkasRooming`/`autoAssignKamar` memasukkan jamaah booking DRAFT → halaman rooming
   menampilkan "3 belum kamar" pada UMR-0101 padahal seed menganggap penuh, dan auto-assign
   menempatkan booking yang belum final. FIX: `STATUS_BOOKING_ROOMING` dipakai seragam di
   seluruh lib rooming + guard `err=draft` di `tambahRoom`/`tambahBus`. (R1–R10, H8-20/21).
2. **Gap portabilitas F054**: bundel `mhutu-export-v1` baru memuat 23 entitas — 22 tabel
   tenant Batch 4.5–8 tidak ikut (config, inventaris, manifest, bagasi, survei, FX, fee,
   anomali, broadcast, SOP, action draft, rooming, bus, struktur). FIX: bundel kini 45
   kumpulan entitas; manifest sha256 tetap. (P5/P6, H8-28..H8-30).
3. **Bug seed Batch 8 sendiri tertangkap cepat**: usulan demo memakai `agents[3]` padahal
   AG-004 tersimpan di variabel `agentTiered` → undefined; diperbaiki sebelum commit.
4. **Dokumentasi salah aritmetika**: AI_PROJECT_STATE Batch 7 & ADR-033 menulis "172 PASS
   (DB 86)" padahal batch45 DB = 16 (total sebenarnya 171). Koreksi: angka nyata sekarang
   240 (DB 123 + HTTP 117), disebut eksplisit di ADR-036.
5. **Server lama memegang port 3000 pasca-recycle** (EADDRINUSE menyisakan next-server lama
   → rute baru 404 saat uji HTTP pertama): proses lama dimatikan, uji diulang pada build baru.
6. **3 asersi Batch 7 usang oleh evolusi**: S1 (52→53 model), S4 (53→54 tabel), S10
   (struktur uji HTTP tidak dibersihkan) — diperbarui + HTTP test kini memulihkan posisi
   seed (H8-31 cleanup struktur uji).
7. **Asersi skrip Batch 8 sendiri**: status redirect server action = 303 (bukan 302/307);
   teks header cetak SPT kapital; marker form ambigu (2 form `agentId` / `roomType` per
   halaman) → marker unik per form ("Kirim usulan ke DIREKTUR", `name="prefix"`).

## Yang selesai di Batch 8

| Area | Status | Bukti eksekusi |
|---|---|---|
| Approval workflow struktur (ADR-034) | DONE & VERIFIED | Usulan FINANCE → H8-6 ok=usulan; duplikat → H8-8 err=sudah_ada; FINANCE memutuskan → H8-9 err=peran; DIREKTUR menyetujui → H8-10 ok=setujui; struktur AG-004 L2→AG-002 aktif bps 40 (H8-11); penyetujui ≠ pengusul (H8-12); audit hash-chain CREATED/APPROVED (H8-13/14); siklus → err=siklus (H8-15); self-approval → err=sendiri (H8-17) |
| Laporan kepatuhan MLM (ADR-034) | DONE & VERIFIED | 5 pemeriksaan deterministik dengan angka sumber; seed: bps kumulatif maks 75 (K1); usulan menunggu terdeteksi; ekspor CSV BOM+disclaimer+TOTAL (H8-26 FIN 200 / H8-27 SALES 403); disclaimer BUKAN penilaian hukum di UI & CSV |
| Auto-assign kamar per gender (ADR-035) | DONE & VERIFIED | Data uji nyata 2L+2P+1 tanpa gender: pria K-01, wanita K-02, tanpa-gender dilewati (R6–R8); idempoten (R9); hard limit tetap (tambahRoom); no-op di keberangkatan penuh (H8-20); audit ROOM_AUTO_RUN (H8-21) |
| Duplikasi rooming (ADR-035) | DONE & VERIFIED | Usulan awal bukan override; 0 jamaah cocok → semua dilewati dengan alasan (R10); duplikasi ke diri sendiri → err=sama (H8-22); konflik kapasitas dilaporkan per baris |
| Cetak SPT Masa PPh 23 (ADR-036) | DONE & VERIFIED | FIN 200 disclaimer+TOTAL+tombol (H8-23); OPS 403 (H8-24); parameter masa diterima (H8-25); tanpa dependensi PDF baru |
| Bundel portabilitas F054 diperlengkapi | DONE & VERIFIED | 45 kumpulan entitas termasuk rooming/bus/struktur/usulan (H8-28..H8-30); sha256 64 char utuh |
| Seed Batch 8 | DONE | 1 usulan menunggu dari FINANCE (AG-004 L1 → AG-001, 40 bps) — konten nyata halaman struktur |
| MySQL baseline | DONE | +commission_change_requests (CHECK level/bps) → 54 tabel |
| Verifikasi Batch 8 | DONE | verify-batch8.mjs **38/38** + verify-batch8-http.mjs **31/31** |

## Hasil verifikasi agregat (bukti)
- `npm run verify` → 16/16 + 27/27 + 17/17 + 25/25 + **38/38** PASS (123)
- `npm run verify:http` → 18/18 + 30/30 + 13/13 + 25/25 + **31/31** PASS (117)
- `npm run build` → hijau (33 halaman statis + route dinamis); `npx eslint src` → 0 masalah

## Yang BELUM selesai (jangan diklaim)
- Porting Laravel 13 + MySQL 8.4 runtime (BLOCKED — PHP tak tersedia di sandbox), adapter
  email/WA kredensial nyata, integrasi VA/Siskohat resmi, SPT format RESMI DJP, slip PDF
  dompdf, uji beban & pentest, HRIS (F020–F022 menunggu keputusan privasi/payroll).

## Status task selanjutnya (Batch 9 rekomendasi)
1. Porting Laravel 13 + MySQL 8.4 (butuh PHP/hosting) — migrations dari 54 tabel baseline.
2. i18n penuh ID/EN/AR di UI (scaffold ada) + laporan compliance MLM ke halaman Kepatuhan.
3. Slip komisi & SPT cetak → PDF server-side saat porting Laravel (dompdf).
4. Demo Pages: screenshot tambahan + halaman publik kepatuhan strukturen.
5. Uji beban anti-oversell & rooming concurrency (butuh runtime MySQL nyata).


---

## Batch 9 — CRM/ERP FULL POWER (20 Desember 2026, ADR-037..043)

Fokus sesuai arahan pemilik: **fitur CRM/ERP full power, yang butuh akses hosting DISKIP dulu**
(porting Laravel, adapter email/WA kredensial nyata, integrasi VA bank tetap BLOCKED). Semua
item di bawah berjalan penuh di runtime Next.js biasa + SQLite demo → siap porting MySQL 8.4
(baseline 75 tabel 1:1).

| Item | Status | Catatan |
|---|---|---|
| ADR-037 AR/AP & aging + pembayaran pemasok | DONE | /app/ar-ap; bucket deterministik; jurnal berimbang; guard outstanding; aktivitas penagihan → CRM |
| ADR-038 Aset tetap & penyusutan | DONE | /app/aset; garis lurus snapshot; run unik per periode; jurnal DEPRECIATION |
| ADR-039 Pengadaan 3-way match | DONE | /app/pengadaan; PO bergaris → GR parsial (hard limit) → faktur → match toleransi 0; jurnal utang hanya untuk faktur ter-match/partial |
| ADR-040 Multi-gudang & opname | DONE | /app/inventaris diperluas; saldo per gudang = Σ movement; TRANSFER_OUT/IN; opname → PENYESUAIAN; reorder |
| ADR-041 HRIS privacy-first (F020/F021/F022) | DONE | /app/hris; presensi consent; cuti; payroll TER + jurnal 4 arah; skrining fairness guard |
| ADR-042 CRM aktivitas & Contact 360 (F019 lanjutan) | DONE | /app/crm; outcome wajib; win/loss; stagnan; referral |
| ADR-043 Rencana tahunan PESTEL (F036) | DONE | /app/perencanaan; target vs aktual receipt; bobot terbuka Σ=100 |
| Ekspor CSV ar_ap/aset/pengadaan/payroll/perencanaan + bundel 66 entitas | DONE | RBAC per modul; payroll ganda (laporan + hris→DIR/FIN) |

**Verifikasi Batch 9:** `verify-batch9.mjs` 49/49 (DB) + `verify-batch9-http.mjs` 49/49 (HTTP,
dengan snapshot/restore penuh — re-runnable 3× identik). Total proyek saat Batch 9: **338 PASS (DB 172 + HTTP 166)** — kini 392 setelah Batch 10.

**Fix bug Batch 9:** (1) FK seed order (leads→agents referral); (2) identitas payroll gross =
pph + net + potongan (kolom `deduction_total` + akun `2-2600 Utang Potongan Gaji`); (3) S1/S4
verify-batch7 & S1/S2 verify-batch8 disinkronkan (≥); (4) RBAC ekspor jenis baru per modul;
(5) restore suite HTTP (payroll posted→draft, GR uji dibersihkan, qtyOnHand direkonsiliasi).

**Sisa (tetap butuh infrastruktur/pemilik):** porting Laravel 13 + MySQL 8.4 (BLOCKED PHP);
adapter email/WA kredensial nyata; integrasi VA/partner resmi; SPT resmi DJP + PDF dompdf;
approval disposisi aset; review hukum payroll sebelum produksi.

---

# Checkpoint Batch 10 — SaaS Tenant Ops & Hardening Produksi (ADR-044..046)

Tanggal: 20 Desember 2026 · Status: IMPLEMENTED & TESTED (demo) · Bukti: **392 PASS (DB 198 + HTTP 194)**, 77 model Prisma + 78 tabel MySQL, bundel 68 entitas, re-runnable 2× identik.

## Yang selesai di Batch 10

| Area | Status | Bukti |
|---|---|---|
| Langganan SaaS berversi + katalog paket (P22) | DONE & VERIFIED | 3 paket seed; invariant tepat-1-aktif; e2e ubah paket DIREKTOR + guard peran FINANCE (H10-9..12) |
| Guard kuota booking di server action | DONE & VERIFIED | `kuota_langganan` redirect sebelum transaksi; mirror bolehBooking diuji di batas (M2) |
| Halaman /app/langganan (DIR+FIN) | DONE & VERIFIED | KPI + metering ambang 80% terbuka + katalog + riwayat; RBAC 3 peran ditolak (H10-2..4) |
| Retensi & purge teraudit (ADR-045) | DONE & VERIFIED | Tenant uji ephemeral: kandidat 3/2/2 → purge tepat → rantai audit UTUH → re-run kandidat 0 (R1..R8) |
| Cron /api/cron/purge | DONE & VERIFIED | 503 tanpa env (desain), 401 salah, 405 GET, 200 dry-run, idempoten (H10-16..20) |
| IDOR lintas-tenant otomatis (ADR-046) | DONE & VERIFIED | 4 arah (jamaah/keberangkatan/langganan/balik) → 404/redirect (H10-21..24) |
| Concurrency anti-oversell nyata | DONE & VERIFIED | 10 paralel pada 3 kursi → 3 sukses / 7 err=oversell / reserved=3 (H10-26..28) |
| Ekspor langganan & retensi + bundel 68 | DONE & VERIFIED | CSV RBAC + 403 SALES; bundel 66→68 entitas (H10-13..15, H9-45 ≥66) |
| Midnight Ka'bah Luxe (UI Batch 9.5) | DONE | Upgrade kemewahan CSS murni tanpa dependensi/gambar, animasi GPU-only |

## Keputusan penting Batch 10

- Perubahan paket = keputusan DIREKTUR (bukan FINANCE) — kontrak SaaS; guard peran diuji.
- Purge HANYA data siklus pendek; TABEL_IMMUTABLE eksplisit (AuditEvent, jurnal, invoice,
  receipt, booking, komisi, RetentionRun) diuji: rantai hash terbukti utuh setelah purge.
- Concurrency: SQLite demo menserialisasi tulisan → timeout transaksi booking 90 dtk +
  DATABASE_URL `connection_limit=1&pool_timeout=120000&socket_timeout=120000` (CI ikut);
  produksi MySQL = row lock, perilaku guard identik.

## Status task selanjutnya (Batch 11 rekomendasi)

1. MFA TOTP untuk DIREKTUR/FINANCE + kebijakan kata sandi (P23 lanjutan).
2. Invoice langganan platform + webhook pembayaran (butuh penyedia) / studi harga (F053).
3. i18n penuh EN/AR-RTL di UI belakang (struktur i18n sudah ada).
4. Uji beban jurnal hash-chain berskala + arsip audit ke bundel terpisah.


---

# Checkpoint Batch 11 — Keamanan Kredensial & Arsip Audit (ADR-047..048)

Tanggal: 20 Desember 2026 · Status: IMPLEMENTED & TESTED (demo) · Bukti: **469 PASS (DB 237 + HTTP 232)**, 80 model Prisma + 81 tabel MySQL, bundel 69 entitas, re-runnable (email uji unik per run; kedua rantai exit 0).

## Yang selesai di Batch 11

| Area | Status | Bukti |
|---|---|---|
| MFA TOTP RFC 4226/6238 murni Node crypto (ADR-047) | DONE & VERIFIED | 10/10 vektor RFC 4226 Appendix D (V1); jendela ±1, format/replay ditolak (V3–V4); tanpa dependensi baru |
| Secret terenkripsi + provisioning QR | DONE & VERIFIED | AES-256-GCM roundtrip dengan kunci env (M1); QR svg + secret di /app/keamanan (H11-27) |
| Anti-replay + kode cadangan sekali-pakai | DONE & VERIFIED | M3 replay ditolak; M4–M7 hash-only + sekali-pakai; H11-21..24 (cadangan diterima→usedAt→dipakai lagi ditolak) |
| Kebijakan sandi P23 (ADR-047) | DONE & VERIFIED | P1–P7 (7 aturan deterministik); H11-7..13 (lemah→rincian; sah→riwayat; pakai-ulang ditolak); riwayat append-only |
| Login produksi-shaped + audit 3 faktor | DONE & VERIFIED | H11-2..5 (sandi salah generik + LOGIN_GAGAL; benar→sesi httpOnly + LOGIN_PASSWORD); H11-14..20 (MFA wajib; valid→LOGIN_MFA_TOTP; replay ditolak) |
| Provisioning MFA via server action nyata | DONE & VERIFIED | H11-25..31 (mulai→QR→konfirmasi→8 kode→matikan; rantai audit SETUP→ENABLED→DISABLED) |
| Arsip audit bundel terpisah (ADR-048) | DONE & VERIFIED | A5–A7 (verifikasi mandiri; payload tamper terdeteksi; label unik P2002); H11-32..38 (KEPATUHAN buat; duplikat ditolak; SALES deny; CSV RBAC; bundel 69) |
| Uji skala rantai 5.200 event | DONE & VERIFIED | A1–A4 (UTUH; verifikasi 84 ms; tamper tepat entryNo 2601; pulih re-runnable) |
| Seed rantai + arsip demo | DONE | Audit seed kini ber-hash (18 event rantai 1–18) + arsip seed-2026-12 (E1) |

## Keputusan penting Batch 11

- Kripto TOTP ditulis sendiri (murni Node crypto) TAPI dibuktikan dengan vektor resmi RFC —
  bukan "kripto buatan sendiri yang dipercaya begitu saja".
- Baris audit TIDAK PERNAH dihapus oleh cleanup suite (append-only mutlak) — ditemukan saat
  uji: menghapus baris tengah rantai memutus hash chain tenant.
- `mustChangePassword` memblokir seluruh halaman kecuali /app/keamanan (guard di requireUser).
- Demo tetap mudah: /masuk menampilkan sandi demo terbuka; kartu satu-klik memakai jalur
  verifikasi nyata (bukan pintas).
- Sesi demo masih cookie-id — upgrade signed-token/rotasi dicatat di sisa backlog (jujur,
  tidak diklaim).

## Checkpoint Batch 12 — Branding Resmi & Landing Grand Luxe (20 Desember 2026)

Lingkup: identitas visual resmi + landing publik + demo Pages. TIDAK menyentuh skema,
server action, RBAC, maupun suite verifikasi — 469 PASS tetap valid.

| Area | Status | Bukti |
|---|---|---|
| Logo resmi MHUTU di seluruh produk | DONE | public/logo-mhutu.png (512px transparan, 91 KB); navbar/hero/footer landing; favicon; PWA icons 192/512 diregenerasi; OG image 1200x630 |
| Landing "Grand Luxe" 14 seksi | DONE | hero strip statistik nyata (469/80/81/41/45); 5 kartu peran RBAC; showcase Tanya Data ber-sitasi; 9 modul + peta 30+ rute; 6 bukti keamanan; harga Basic 499rb/Pro 1,49jt/Enterprise 4,99jt dari DB; FAQ murni CSS |
| Ringan | DONE | 0 dependensi baru, 0 client JS baru; animasi transform/opacity only; aset baru < 300 KB |
| Demo Pages sinkron | DONE | logo nav/hero/footer/sidebar; favicon+og:image; strip statistik; kartu Batch 12; roadmap Phase 12 SELESAI + Phase 13 TERJADWAL; footer demo.html 240→469 PASS |
| Dokumen | DONE | ADR-049; checkpoint ini; README tidak berubah angka (469/80/81 tetap) |

Keputusan kunci: harga diberi label katalog demo; disclaimer data sintetis & batas
SISKOHAT/Siskopatuh/Nusuk dipertahankan di semua titik klaim.

## Status task selanjutnya (Batch 13 rekomendasi)

1. Sesi signed-token + rotasi + daftar perangkat aktif (hardening sesi).
2. i18n penuh EN/AR-RTL di UI belakang (struktur i18n sudah ada).
3. Halaman publik kepatuhan strukturen (dari Batch 8 sisa) + dashboard keamanan agregat.
4. Porting Laravel 13 + MySQL 8.4 (BLOCKED — PHP sandbox) dari baseline 81 tabel.

## Checkpoint Batch 13 — Rebrand "Zamrud Haji Luxe" (ADR-050)

**Tanggal:** 20 Desember 2026 · **Pemicu:** arahan pemilik — jangan pakai logo
transparan; pakai logo resmi berlatar putih; perbaiki & brandkan SEMUA pewarnaan
dengan logo.

| Area | Status | Bukti |
|---|---|---|
| Ekstraksi warna logo numerik | DONE | PIL full-sampling: zamrud #00984B (25,6%), hijau hutan #114D34, putih 50,9% |
| Palet + design tokens | DONE | pine-*/zamrud-* di @theme (globals.css) + :root --mhutu-*; rename 59 file nol sisa navy/gold |
| Uji kontras WCAG 2.2 | DONE | 21/21 kombinasi kunci LULUS AA (skrip numerik; placeholder dinaikkan slate-500) |
| Aset dari logo resmi | DONE | logo-mhutu.jpg 38 KB; PWA icon 192/512 rounded; favicon.ico; OG 1200x630 gradient zamrud; PNG transparan dihapus |
| Landing + app ter-brand | DONE | logo-chip putih cincin zamrud; hero-pattern/pattern-arabesque/zamrud-hairline/gradient teks; semua tombol+form+tabel+badge |
| Demo Pages sinkron | DONE | var palet baru; chip putih; hero zamrud; btn-zamrud 5,05:1; kartu Batch 13 + koreksi deskripsi logo |
| Dokumen | DONE | ADR-050; checkpoint ini; angka 469 PASS / 80 model / 81 tabel / 45→46 ADR tidak berubah fungsional |

Keputusan kunci: warna CTA kecil wajib zamrud-600 #008040 (putih 5,05:1);
#00984B murni hanya untuk aksen/teks besar; emas dihapus total dari sistem.

## Status task selanjutnya (Batch 14 rekomendasi)

1. Sesi signed-token + rotasi + daftar perangkat aktif (hardening sesi).
2. i18n penuh EN/AR-RTL di UI belakang (struktur i18n sudah ada).
3. Halaman publik kepatuhan strukturen (dari Batch 8 sisa) + dashboard keamanan agregat.
4. Porting Laravel 13 + MySQL 8.4 (BLOCKED — PHP sandbox) dari baseline 81 tabel.

---

# MHUTU — AI PROJECT STATE (Checkpoint Batch 14 — Hardening Sesi)

**Tanggal:** 22 Desember 2026 · **Pemicu:** rekomendasi Batch 13 — sesi signed-token
+ rotasi + daftar perangkat aktif (utang keamanan "Sisa Batch 11+").

| Area | Status | Bukti |
|---|---|---|
| Model `UserSession` (81 model / 82 tabel) | DONE | tokenHash UNIQUE (sha256, **hash-only**), tokenPrefix 12 char tampilan, UA ≤250 char, loginVia, revokedAt/Reason, indeks (userId, revokedAt, expiresAt) |
| `src/lib/sesi.ts` (kripto murni Node) | DONE | token 256-bit + HMAC-SHA256 (kunci scrypt SESSION_SECRET → OTP_SECRET → VAULT_SECRET) + lookup sha256; tanpa dependensi baru |
| Login & keluar terintegrasi | DONE | masuk → buatSesi + terbitkanCookieSesi (HttpOnly, SameSite=Lax, Max-Age 43200, COOKIE_SECURE=1 untuk TLS); keluar → pencabutan server-side + hapus cookie |
| Rotasi saat kredensial berubah | DONE | ganti sandi → rotasi token perangkat ini + cabut SEMUA perangkat lain (revokedReason rotasi_sandi) — e2e H11-9b menangkap cookie rotasi |
| Daftar perangkat & pencabutan | DONE | /app/keamanan: tabel sesi aktif + badge "Perangkat ini" + cabut satuan / cabut lainnya — kepemilikan divalidasi server (anti-IDOR) |
| Audit lifecycle sesi | DONE | SESSION_CREATED / SESSION_ROTATED / SESSION_REVOKED / SESSION_REVOKED_OTHERS — append-only berantai hash |
| Suite lama naik kelas | DONE | 7 suite HTTP menanam sesi nyata bertanda tangan (marker MHUTU-UJI-B14-HTTP, cleanup re-runnable); FK guard pengguna uji; batch10-http sesi tenant-uji signed |
| Verifikasi Batch 14 | DONE | verify-batch14.mjs **37/37** + verify-batch14-http.mjs **23/23** — total proyek **530 PASS** (DB 274 + HTTP 256), 81 model + 82 tabel, bundel 69 entitas |

Keputusan kunci: cookie legacy berisi id-mentah kini **DITOLAK** (fail-closed) dan
ditest eksplisit (H14-6..8); pencabutan = server-side (bukan sekadar hapus cookie);
lastSeenAt di-throttle 1 tulisan/menit/sesi.

## Status task selanjutnya (Batch 15 rekomendasi)

1. i18n penuh EN/AR-RTL di UI belakang (struktur i18n.ts sudah ada sejak Batch 2).
2. Halaman publik kepatuhan strukturen (sisa Batch 8) + dashboard keamanan agregat.
3. Porting Laravel 13 + MySQL 8.4 (BLOCKED — PHP sandbox) dari baseline 82 tabel.
4. Rate limit terdistribusi per-IP + kunci kripto di KMS/HSM (produksi).
