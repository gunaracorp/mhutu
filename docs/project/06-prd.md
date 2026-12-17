# 06 — Product Requirements Document (PRD)
Versi v1.2 · Status: ACCEPTED · Cakupan = Batch 1–4.5 (prototype teruji) + roadmap

## Masalah pengguna utama
1. Data terpecah antar divisi → angka tidak konsisten.
2. Pembayaran/komisi sulit ditelusuri → sengketa.
3. Risiko dokumen/keberangkatan ditemukan terlambat.
4. Kinerja pemasok tidak terukur dari bukti.
5. Jamaah & keluarga tidak punya status transparan.

## Requirement fungsional (Batch 1–4.5 — DONE & VERIFIED kecuali dicatat)
- Multi-tenant + RBAC deny-by-default (5 peran) + audit append-only tamper-evident.
- CRM lead→jamaah; katalog paket & keberangkatan; booking → invoice → receipt → rekonsiliasi.
- Jurnal double-entry immutable (DR=K wajib); laporan + ekspor CSV; pajak PPh 23.
- Komisi: rate/fixed/tiered + target + slip + payout; refund full/partial multi-approval.
- Portal jamaah (status/pembayaran/dokumen/keberangkatan) server-authoritative.
- Kepatuhan: izin registry + tugas + Policy Engine berversi (status efektif + dampak).
- Pemasok: PO kurs lock, bukti pemenuhan wajib, SLA dari bukti, simulasi telat, konsentrasi risiko.
- Kasus: state machine + resolusi wajib; Tanya Data deterministik + role gate + abstain.
- Proyeksi kas 13 minggu; ekspor portabilitas mhutu-export-v1 + manifest sha256.

## Non-fungsional (kondisi saat ini)
- Keamanan: security headers, rate limit login (in-memory), vault privat + signed URL,
  magic bytes scan stub, paspor ter-mask. MFA/file-level encryption = produksi.
- Aksesibilitas: mobile-first, label aria pada form baru; senior-mode penuh = Fase 19.
- Kinerja: SQLite demo; MySQL 8.4 baseline tersedia untuk produksi.
- Portabilitas: Prisma + SQL baseline; ekspor JSON terchecksum.

## Di luar cakupan (eksplisit)
Streaming audio TGS, marketplace lintas negara, native apps, payroll penuh, inventory penuh
(Fase 16), integrasi VA/gateway nyata (butuh perjanjian), integrasi platform pemerintah
(butuh otorisasi).
