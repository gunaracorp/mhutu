# MHUTU — Prototype Fase 2

**MHUTU — Manajemen Haji & Umrah Terpadu**: lapisan kerja harian penyelenggara haji &
umrah (PPIU/PIHK/KBIHU) — dari prospek, dokumen, pembayaran, hingga kepulangan jamaah,
dengan bukti proses yang dapat diaudit (audit trail + jurnal double-entry).

> Seluruh data pada prototype ini adalah **data sintetis (simulasi)**. Tidak ada data
> jamaah sungguhan. Sistem tidak menggantikan SISKOHAT, Siskopatuh, Nusuk, atau sistem
> resmi lainnya, dan bukan penampung dana jamaah.

## Situs demo (GitHub Pages)

- Demo interaktif: **https://gunaracorp.github.io/mhutu/** — landing + demo SPA 12 modul
  (RBAC 5 peran, rekonsiliasi, komisi, refund — data sintetis di localStorage).
- Sumber demo: folder `docs/` pada cabang `main` (Pages source: main /docs).

## Menjalankan di lokal

```bash
npm install
cp .env.example .env          # opsional: atur VAULT_SECRET sendiri
npx prisma db push            # buat SQLite (prisma/dev.db)
node prisma/seed.mjs          # data demo sintetis
npm run dev                   # http://localhost:3000
```

## Akun demo (tanpa kata sandi — mode demonstrasi)

| Email | Peran | Cakupan |
|---|---|---|
| direktur@demo.mhutu.id | Direktur | Semua modul |
| finance@demo.mhutu.id | Finance | Keuangan, laporan/jurnal, brankas, booking, kepatuhan, audit |
| sales@demo.mhutu.id | Sales/CRM | Leads, jamaah, paket, keberangkatan, booking (tanpa angka keuangan) |
| ops@demo.mhutu.id | Operasional | Jamaah, brankas dokumen, paket, keberangkatan, booking |
| compliance@demo.mhutu.id | Kepatuhan | Kepatuhan, brankas dokumen, jamaah, audit |

## Modul (Batch 1 + Batch 2 + Batch 3)

| Modul | Batch | Sorotan |
|---|---|---|
| Landing publik + RBAC 5 peran | 1 | Deny-by-default per halaman |
| Dashboard KPI | 1 | Antrean rekonsiliasi, kalender izin |
| CRM Leads → konversi jamaah | 1 | State machine + audit |
| Jamaah 360 + checklist dokumen + consent | 1 | Paspor hanya tampil ter-mask |
| Paket + Keberangkatan + readiness gate | 1 | Hard blocker menghalangi release |
| Booking + anti-oversell atomik | 1 | Reservasi kursi atomik di server |
| Keuangan: invoice, receipt, alokasi, rekonsiliasi, reversal, void | 1 | Alokasi tidak pernah melebihi sisa tagihan |
| Laporan & Jurnal double-entry | 2 | Neraca saldo, buku jurnal, posting manual wajib berimbang, ekspor CSV |
| Brankas Dokumen | 2 | Penyimpanan privat, magic bytes + sha256, signed URL HMAC 5 menit, scan stub EICAR, blokir/pulihkan |
| Notifikasi in-app | 2 | Eksepsi/jatuh tempo/readiness, difilter per peran + badge unread |
| PWA manifest + i18n scaffold | 2 | Instalasi PWA + struktur ID/EN/AR (RTL-ready) |
| **Engine Komisi Agen (ADR-009)** | **3** | Akrual otomatis saat rekonsiliasi (rate bps / fixed per jamaah), payout double-entry, pembatalan otomatis saat reversal/refund, halaman /app/komisi + ekspor CSV |
| **Refund dana penuh (ADR-010)** | **3** | Dua fase (ajukan → proses): tarik alokasi, jurnal REFUND DR Piutang/CR Kas, rekalkulasi invoice, batalkan komisi — atomik |
| **Baseline MySQL 8.4** | **3** | `sql/mhutu_core_schema_mysql.sql` — 27 tabel InnoDB 1:1 dari schema.prisma, siap porting shared hosting |
| Kepatuhan: registry izin & tugas | 1 | PIHK jatuh tempo terdeteksi |
| Audit trail append-only + outbox | 1 | Setiap mutasi tercatat atomik |

## Aturan posting jurnal (ADR-007/009/010)

- Penerbitan invoice → `DR Piutang Jamaah / CR Pendapatan Paket`
- Rekonsiliasi penerimaan → `DR Kas & Bank / CR Piutang Jamaah` (atau `CR Pendapatan` bila tanpa invoice)
- Akrual komisi agen → `DR Beban Komisi (5-5200) / CR Utang Komisi (2-2200)`; payout → `DR Utang / CR Kas`
- Refund dana penuh → `DR Piutang/Pendapatan / CR Kas` + pembatalan komisi terkait
- Reversal / void → **entry pembalik** diposting; baris jurnal asli tidak pernah diubah
- Jurnal manual → ditolak server bila total debit ≠ total kredit
- Kontrol integritas: neraca saldo wajib berimbang (`TOTAL D−K = 0`)

## Jalur produksi shared hosting

Prototype ini bukan artefak produksi. Jalur produksi mengikuti Developer Pack:
**Laravel 13 + PHP 8.3–8.5 + MySQL 8.4** (lihat `docs/DECISION_LOG.md` ADR-001).
Baseline skema MySQL terbaru berada pada `sql/mhutu_core_schema_mysql.sql`
(27 tabel, termasuk komisi & refund Batch 3) — siap dipetakan ke migrations Laravel;
schema Prisma (`prisma/schema.prisma`) tetap sebagai spesifikasi hidup.

## Peta jalan

- **Batch 1 / Fase 1** — vertical slice MVP (rilis di repo ini).
- **Batch 2 / Fase 2** — jurnal double-entry, brankas dokumen, notifikasi, PWA/i18n scaffold (rilis di repo ini).
- **Batch 3 / Fase 3** — engine komisi agen + refund dana penuh + baseline MySQL 8.4 + demo GitHub Pages interaktif (rilis di repo ini).
- **Batch 4 / Fase 4** — porting Laravel+MySQL shared hosting, portal jamaah, PWA offline penuh, analitik & AI, integrasi partner resmi (status PLANNED), SaaS multi-tenant.

Status per item: lihat `docs/MASTER_BACKLOG.md`.

## Struktur

```
prisma/schema.prisma    skema data (turunan sql/mhutu_core_schema_mysql.sql, disederhanakan untuk demo)
prisma/seed.mjs         seed data sintetis (termasuk jurnal, brankas, notifikasi, komisi, refund)
sql/mhutu_core_schema_mysql.sql  baseline MySQL 8.4 — 27 tabel InnoDB siap shared hosting
src/lib/                db, auth/RBAC, journal, komisi, vault, i18n, state machine, audit+outbox, format
src/components/         UI primitives (Card, Badge, KpiCard, ikon)
src/app/                landing publik, /masuk, /app/* (dashboard, leads, jamaah, vault, paket,
                        keberangkatan, booking, keuangan, komisi, laporan, kepatuhan, notifikasi, audit),
                        /api/vault/[id] (unduh signed), /api/export (CSV)
docs/                   AI_PROJECT_STATE.md, DECISION_LOG.md, MASTER_BACKLOG.md
                        + situs demo GitHub Pages (index.html, demo.html, assets/)
```

## Keamanan (demo → produksi)

- Demo: sesi tanpa sandi + cookie httpOnly/SameSite; produksi wajib MFA, rate limiting, rotasi sesi.
- Paspor hanya ter-mask (produksi: field-level encryption + HMAC fingerprint, ADR-006).
- Brankas: magic bytes + sha256 + signed URL (produksi: object storage privat + KMS + antivirus nyata, ADR-008).
- Semua mutasi domain + jurnal berada dalam satu transaksi DB (atomik + teraudit).
