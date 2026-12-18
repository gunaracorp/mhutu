# MHUTU — Prototype Fase 5 (Penyempurnaan Benchmark 55 Fitur)

**MHUTU — Manajemen Haji & Umrah Terpadu**: lapisan kerja harian penyelenggara haji &
umrah (PPIU/PIHK/KBIHU) — dari prospek, dokumen, pembayaran, hingga kepulangan jamaah,
dengan bukti proses yang dapat diaudit (audit trail tamper-evident + jurnal double-entry
+ policy engine berversi).

> Seluruh data pada prototype ini adalah **data sintetis (simulasi)**. Tidak ada data
> jamaah sungguhan. Sistem tidak menggantikan SISKOHAT, Siskopatuh, Nusuk, atau sistem
> resmi lainnya, dan bukan penampung dana jamaah.

## Situs demo (GitHub Pages)

- Demo interaktif: **https://gunaracorp.github.io/mhutu/** — landing + demo SPA 16 modul
  (RBAC 5 peran, rekonsiliasi, komisi, refund, manifest+bagasi, inventaris, survei,
  pengaturan/SOP — data sintetis di localStorage).
- Sumber demo: folder `docs/` pada cabang `main` (Pages source: main /docs).
- Contoh katalog publik white-label (fitur aplikasi): jalankan aplikasi lalu buka
  `/katalog/amanah-demo` — satu katalog tenant menjadi halaman publik (F040).

## Menjalankan di lokal

```bash
npm install
cp .env.example .env          # opsional: atur VAULT_SECRET sendiri
npx prisma db push            # buat SQLite (prisma/dev.db)
node prisma/seed.mjs          # data demo sintetis
npm run dev                   # http://localhost:3000
```

## Verifikasi (bukti tanpa klaim)

```bash
node scripts/verify-batch45.mjs        # 17/17 PASS (Batch 4.5: ledger, hash chain, isolasi tenant,
                                       # hard gate, policy dates, SLA sampel, invariant)
node scripts/verify-batch5.mjs         # 27/27 PASS (Batch 5: config berversi, kartu stok append-only,
                                       # checksum manifest, kustodi bagasi, revaluasi kurs, fee,
                                       # anomali, broadcast consent, dekomposisi varians, SOP,
                                       # isolasi tenant, kelengkapan seed)
node scripts/verify-batch45-http.mjs   # 18/18 PASS (Batch 4.5 HTTP: headers, RBAC, render, ekspor)
node scripts/verify-batch5-http.mjs    # 30/30 PASS (Batch 5 HTTP: 10 halaman baru render, RBAC 5 kasus,
                                       # katalog publik, ekspor regulator, portal agen)
# ^ dua skrip HTTP butuh server berjalan (npm run start)
```

## Modul aplikasi (Batch 5 — semua halaman dengan RBAC deny-by-default)

| Domain | Modul |
|---|---|
| CRM & jamaah | Leads (skor explainable F018), Jamaah 360, Portal jamaah + upload (F042), Portal agen (F031) |
| Transaksi | Paket, Keberangkatan, Booking (anti-oversell), Katalog publik white-label (F040) |
| Keuangan | Invoice/pembayaran/rekonsiliasi, Komisi bertingkat + PPh 23, Pajak, Proyeksi kas 13M, **Revaluasi kurs (F011), Anomali (F012), Fee kanal (F014)** |
| Operasional | Readiness hard gate, **Manifest berversi + konflik (F025), Bagasi QR chain-of-custody (F026), Survei (F027), Inventaris + readiness kit (F015/F016)** |
| Tata kelola | Kepatuhan + Policy Engine, Kasus & bukti, Audit hash-chain, **SOP berversi (F046)** |
| Intelijen | Analitik (repeat F033, varians F034, kesehatan F035), Laporan + P&L keberangkatan (F010), Tanya Data + usulan tindakan (F047/F048), Notifikasi + broadcast consent (F019/F045), **Pengaturan berversi (F003/F051)** |
| Interoperabilitas | Ekspor CSV (neraca/jurnal/komisi/pajak/manifest/regulator) + bundel portabilitas mhutu-export-v1 (F054) |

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
| **Baseline MySQL 8.4** | **3** | `sql/mhutu_core_schema_mysql.sql` — skema InnoDB 1:1 dari schema.prisma, siap porting shared hosting |
| **Komisi bertingkat + pajak (ADR-012)** | **4** | Mode `tiered` (Silver/Gold/Platinum dari kumulatif penjualan), target tahunan + progress bar, payout memotong PPh 23 (akun 2-2300), slip komisi siap cetak, laporan bukti potong + CSV |
| **Refund parsial multi-approval (ADR-011)** | **4** | Pipeline L1 Direktur → L2 Finance → proses; refund parsial dicicil tanpa membatalkan komisi; sisa refundable dijaga server |
| **Portal Jamaah (P18, ADR-013)** | **4** | `/portal`: login kode booking + 4 digit HP — status pembayaran, checklist dokumen, info keberangkatan H-, tahapan program |
| **Analitik (P20 foundation)** | **4** | Tren penerimaan 6 bulan, funnel CRM, okupansi keberangkatan, rasio beban komisi, top agen vs target |
| **Policy & Compliance Engine (ADR-017)** | **4.5** | Registry kebijakan berversi (yurisdiksi, penerbit, sumber, tanggal efektif, jadwal review, peta dampak); status efektif dihitung dari tanggal; entri demo = sintetis berlabel |
| **Supplier Reliability Engine (ADR-014)** | **4.5** | PO dengan kurs lock, bukti pemenuhan wajib, skor SLA hanya dari bukti terdokumentasi (sampel ≥ 3), konsentrasi risiko, simulasi keterlambatan read-only |
| **Evidence & Case Management (ADR-015)** | **4.5** | Kasus insiden/komplain/dispute append-only; penutupan wajib resolusi; state machine ketat |
| **Audit tamper-evident (ADR-016)** | **4.5** | Hash chain per tenant (sha256, GENESIS); badge RANTAI UTUH/PUTUS; tamper terdeteksi otomatis |
| **Tanya Data — Ask MHUTU (ADR-018)** | **4.5** | Copilot deterministik read-only: intent Bahasa Indonesia, sitasi record, abstain tanpa menebak, gate metrik uang per peran |
| **Proyeksi Kas 13 Minggu** | **4.5** | Inflow/outflow deterministik dari invoice + PO kurs lock; asumsi eksplisit; peringatan defisit |
| **Portabilitas data (F054)** | **4.5** | `/api/export?jenis=bundel` → mhutu-export-v1: manifest + sha256 + 23 entitas (bukan lock-in) |
| **Hardening** | **4.5** | Security headers, rate limit login, .env hygiene, RBAC 4 halaman baru |
| Kepatuhan: registry izin & tugas | 1 | PIHK jatuh tempo terdeteksi |
| Audit trail append-only + outbox | 1 | Setiap mutasi tercatat atomik |

## Aturan posting jurnal (ADR-007/009/010/011/012)

- Penerbitan invoice → `DR Piutang Jamaah / CR Pendapatan Paket`
- Rekonsiliasi penerimaan → `DR Kas & Bank / CR Piutang Jamaah` (atau `CR Pendapatan` bila tanpa invoice)
- Akrual komisi agen → `DR Beban Komisi (5-5200) / CR Utang Komisi (2-2200)`
- Payout komisi (Batch 4) → `DR Utang Komisi (2-2200) bruto / CR Kas (1-1000) netto / CR Utang Pajak PPh 23 (2-2300)`
- Refund penuh → `DR Piutang/Pendapatan / CR Kas` + pembatalan komisi terkait
- Refund parsial (Batch 4) → `DR Piutang/Pendapatan / CR Kas` hanya sebesar nominal; receipt tetap reconciled; komisi tidak dibatalkan
- Reversal / void → **entry pembalik** diposting; baris jurnal asli tidak pernah diubah
- Jurnal manual → ditolak server bila total debit ≠ total kredit
- Kontrol integritas: neraca saldo wajib berimbang (`TOTAL D−K = 0`)

## Jalur produksi shared hosting

Prototype ini bukan artefak produksi. Jalur produksi mengikuti Developer Pack:
**Laravel 13 + PHP 8.3–8.5 + MySQL 8.4** (lihat `docs/DECISION_LOG.md` ADR-001).
Baseline skema MySQL terbaru berada pada `sql/mhutu_core_schema_mysql.sql`
(28 tabel, termasuk komisi bertingkat, pajak, refund multi-approval Batch 4) — siap
dipetakan ke migrations Laravel; schema Prisma (`prisma/schema.prisma`) tetap
sebagai spesifikasi hidup.

## Peta jalan

- **Batch 1 / Fase 1** — vertical slice MVP (rilis di repo ini).
- **Batch 2 / Fase 2** — jurnal double-entry, brankas dokumen, notifikasi, PWA/i18n scaffold (rilis di repo ini).
- **Batch 3 / Fase 3** — engine komisi agen + refund dana penuh + baseline MySQL 8.4 + demo GitHub Pages interaktif (rilis di repo ini).
- **Batch 4 / Fase 4** — komisi bertingkat + target + slip + PPh 23 (ADR-012), refund parsial multi-approval (ADR-011), portal jamaah (P18/ADR-013), analitik (P20) (rilis di repo ini).
- **Batch 4.5 / Maximization** — mesin diferensiasi §5.1–§5.5 (policy, supplier, kasus, audit hash chain, Tanya Data), proyeksi kas, portabilitas, hardening, 12 dokumen, matriks 55 fitur (rilis di repo ini).
- **Batch 5 / Fase 5** — porting Laravel+MySQL shared hosting, OTP portal produksi, PWA offline penuh, adapter email/WA nyata, komisi strukturen, integrasi partner resmi (status PLANNED), SaaS multi-tenant.

Status per item: lihat `docs/MASTER_BACKLOG.md`.

## Struktur

```
prisma/schema.prisma    skema data (33 tabel; Batch 4.5: policy, supplier, kasus, audit hash)
prisma/seed.mjs         seed data sintetis lengkap Batch 1–4.5
sql/mhutu_core_schema_mysql.sql  baseline MySQL 8.4 — 33 tabel InnoDB siap shared hosting
src/lib/                db, auth/RBAC, journal, komisi (rate/fixed/tiered + pajak), vault, portal, i18n,
                        state machine, audit+outbox (hash chain), kebijakan, pemasok, proyeksi, tanya, format
src/components/         UI primitives (Card, Badge, KpiCard, ikon)
src/app/                landing publik, /masuk, /app/* (dashboard, leads, jamaah, vault, paket,
                        keberangkatan, booking, keuangan, komisi + slip, laporan, pajak, analitik,
                        kepatuhan + policy registry, pemasok, kasus, proyeksi, tanya, notifikasi, audit),
                        /portal/* (portal jamaah P18), /api/vault/[id], /api/export (CSV + bundel JSON)
scripts/                verify-batch45.mjs (16 uji DB) + verify-batch45-http.mjs (18 uji HTTP) + verify-batch4.mjs
docs/                   AI_PROJECT_STATE.md, DECISION_LOG.md (ADR-001…018), MASTER_BACKLOG.md,
                        FEATURE_STATUS.md (55 fitur) + situs demo GitHub Pages (index.html, demo.html, assets/)
docs/project/           12 dokumen dasar wajib (charter, IP, riset, regulasi, proses, PRD, spec,
                        arsitektur, data dictionary, API, security/AI, UX/QA/ops)
```

## Demo situs & akun portal

- Back office: login satu klik di `/masuk` (5 akun demo per peran).
- Portal jamaah: `/portal` — demo: **kode booking `BKG-2026-001` + 4 digit HP `1127`**
  (atau `BKG-2026-010` + `6001`). Mekanisme ini hanya untuk demonstrasi; produksi memakai OTP (ADR-013).

## Keamanan (demo → produksi)

- Demo: sesi tanpa sandi + cookie httpOnly/SameSite; produksi wajib MFA, rate limiting, rotasi sesi.
- Paspor hanya ter-mask (produksi: field-level encryption + HMAC fingerprint, ADR-006).
- Brankas: magic bytes + sha256 + signed URL (produksi: object storage privat + KMS + antivirus nyata, ADR-008).
- Semua mutasi domain + jurnal berada dalam satu transaksi DB (atomik + teraudit).
