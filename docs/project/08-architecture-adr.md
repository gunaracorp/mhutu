# 08 — Solution Architecture & Decision Records
Versi v1.2 · Status: ACCEPTED · Lengkap: ../DECISION_LOG.md (ADR-001…ADR-018)

## Prinsip arsitektur (bertahan sampai 2046)
1. Konsep domain & aturan bisnis lebih awet dari UI/framework.
2. Tenant eksplisit di setiap record + enforced server-side.
3. RBAC deny-by-default; data minimization; audit append-only.
4. Kontrak API berversi; dependensi eksternal = adapter, bukan domain.
5. Kebijakan berversi dengan tanggal efektif; portabilitas relasional.
6. Modular monolith dulu; deterministik untuk angka uang; AI menjelaskan, bukan sumber kebenaran.

## Peta arsitektur saat ini
- Prototype teruji: Next.js 16 (App Router, Server Actions) + Prisma + SQLite (ADR-001).
- Baseline produksi shared hosting: MySQL 8.4 (33 tabel) — sql/mhutu_core_schema_mysql.sql.
- Lapisan: lib domain (state machine, jurnal, komisi, kebijakan, pemasok, proyeksi, tanya)
  terpisah dari UI; UI = server components + aksi server; audit + outbox atomik per mutasi.

## Keputusan kunci (ringkas)
| ADR | Keputusan |
|---|---|
| 001 | Prototype Next.js teruji; produksi Laravel/MySQL (porting dipetakan) |
| 007 | Jurnal immutable + reversal; anti unbalanced |
| 009–012 | Komisi akrual-akurat, refund multi-approval, tiered + PPh 23 |
| 014–017 | PO kurs lock, kasus append-only, audit hash chain, policy engine |
| 018 | Tanya Data deterministik + abstain; gateway AI di Phase 23 |
