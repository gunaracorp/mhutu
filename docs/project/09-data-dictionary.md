# 09 — ERD, Schema & Data Dictionary
Versi v1.2 · Status: ACCEPTED · Sumber kebenaran: prisma/schema.prisma (33 tabel) + MySQL baseline

## Konvensi
- publicId cuid = referensi aman di URL; id internal tetap ada.
- Uang: integer rupiah (demo) → minor-unit ISO 4217 BIGINT di produksi (ADR-002).
- Multi-tenant: tenant_id di setiap tabel domain + composite UNIQUE(tenant, code/number).
- Append-only: journal_entries/journal_lines/audit_events tidak pernah diupdate-hapus.

## Tabel (ringkas per grup)
- **Identitas**: tenants, users (role ENUM 5 peran)
- **CRM**: leads, consents
- **Jamaah**: pilgrims (paspor ter-mask), document_items, vault_files (sha256, signed URL)
- **Katalog**: packages, departures, readiness_checks (isHardBlocker)
- **Transaksi**: bookings, booking_pilgrims, invoices, invoice_lines, receipts, allocations
- **Uang**: journal_entries, journal_lines, commissions, refunds, commission_tiers
- **Batch 4.5**: policy_items, suppliers, supplier_orders, case_files, case_updates
- **Infra**: audit_events (+prev_hash/hash/entry_no), outbox_events, notifications, licenses, compliance_items

## Rantai referensi kunci
Booking → Departure → Package; Invoice → Booking; Receipt → Invoice (via Allocation);
Commission → Receipt+Agent; Refund → Receipt; SupplierOrder → Supplier+Departure;
CaseFile.refPublicId → entitas apa pun (polimorfik ringan).

## Status
- SQLite demo terpush via prisma db push; seed sintetis lengkap.
- MySQL 8.4: CREATE IF NOT EXISTS + catatan ALTER untuk instalasi lama (audit hash).
- ERD visual: menyusul Fase 9 (Mermaid dari schema — tanpa alat baru).
