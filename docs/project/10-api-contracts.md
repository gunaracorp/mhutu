# 10 — API/Integration Contracts
Versi v1.2 · Status: ACCEPTED (internal) · Versi kontrak eksternal = Fase 24

## Endpoint internal (RBAC wajib)
| Endpoint | Metode | RBAC | Keluaran |
|---|---|---|---|
| /api/export?jenis=neraca\|jurnal\|komisi\|pajak | GET | laporan/komisi/pajak sesuai jenis | CSV (BOM + ;, Excel-ID) |
| /api/export?jenis=bundel | GET | laporan | JSON mhutu-export-v1: manifest{format, generatedAt, entities, sha256} + data{23 entitas} |
| /api/vault/unduh/<publicId>?exp&sig | GET | sesi sah + peran vault | berkas privat (signed HMAC, kedaluwarsa 5 menit) |

## Aturan kontrak
1. Semua response data pribadi: Cache-Control: private, no-store.
2. Keluaran angka uang = integer; format tampilan di UI (Babel id-ID).
3. Setiap ekspor tercatat EXPORT_EXECUTED di audit (aktor + checksum).
4. Mutasi HANYA lewat Server Actions (bukan API publik) → tidak ada CSRF surface API publik;
   kontrak REST eksternal berversi (/v1) = Fase 24 dengan webhook signature + idempotency
   key + retry + dead-letter.

## Integrasi eksternal (jalan, bukan asumsi)
- Payment/VA: hanya dengan perjanjian resmi bank/PJP — adapter per penyedia.
- WhatsApp/Email/SMS: provider resmi + consent + suppression list.
- Platform pemerintah: TIDAK di-scrape; hanya adaptor format resmi yang diotorisasi.
