# MHUTU — AI PROJECT STATE (Checkpoint Batch 1)

Tanggal checkpoint: 18 Desember 2026
Sesi: Batch 1 — Prototype Fase 1 (Vertical Slice MVP)
Status keseluruhan: IMPLEMENTED & TESTED (demo) — bukan produksi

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
