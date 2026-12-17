# 12 — UX/UI System, QA, Deployment & Operations Plan
Versi v1.2 · Status: ACCEPTED · Bahasa: Indonesia (struktur multi-bahasa siap)

## UX/UI
- Identitas orisinal: navy gelap + emas, komponen sendiri (Card/Badge/KpiCard), tailwind.
- Mobile-first; form baru membawa aria-label; state kosong/eror dirancang (EmptyState/Alert).
- Senior-friendly penuh (font besar, langkah minim) = Fase 19 (portal jamaah).
- Setiap aksi berbahaya: preview/guard + konfirmasi + audit (contoh: refund L1→L2→proses).

## QA
- verify-batch45.mjs (DB): ledger per tenant, hash chain + tamper, isolasi tenant,
  hard gates, policy dates, SLA sampel, invariant proyeksi, kelengkapan seed — 16/16 PASS.
- verify-batch45-http.mjs (HTTP): headers, render per halaman, RBAC lintas peran,
  ekspor bundel + checksum — 18/18 PASS.
- Regresi Batch 1–4 tetap berlaku (komisi, refund, portal). Load test = Fase 25 (MySQL).
- Data uji: SELALU sintetis; dilarang paspor/pembayaran sungguhan di fixtures.

## Deployment
- Prototype: `npm install && npx prisma db push && node prisma/seed.mjs && npm run dev`.
- Shared hosting (target): MySQL baseline 33 tabel + Laravel porting (peta di ADR-001);
  dokumen privat di luar webroot; cron untuk outbox dispatcher; backup + UJI RESTORE.
- Demo publik: GitHub Pages docs/ (statis) — sinkron dengan state aplikasi per batch.

## Operasi
- Notifikasi in-app; outbox untuk integrasi; dead-letter review.
- Monitoring produksi: SLO dipasang saat pilot; SLA publik hanya dijanjikan setelah terukur
  dan legal review (F052 DESIGNED).
- Incident playbook: contain → preserve evidence → assess → notify (sesuai kewajiban) →
  remediate → review; kasus keamanan masuk modul Kasus.
