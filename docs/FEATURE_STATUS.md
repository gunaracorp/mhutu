# MHUTU — Feature Status Matrix (Benchmark 55 Fitur)

Matriks status terhadap *MHUTU/Erahajj Public Feature Benchmark* (55 fitur terpetakan, snapshot riset publik 18 Desember 2026). **Tidak ada klaim tanpa bukti** — setiap baris memakai kosakata status OMNIMASTER:

| Label | Makna |
|---|---|
| `DONE & VERIFIED` | Diimplementasikan + diuji; bukti ada (script/halaman/E2E) |
| `IMPLEMENTED, NOT VERIFIED` | Kode ada; pengujian runtime/acceptance belum lengkap |
| `DESIGNED` | Spesifikasi/alur/model saja |
| `NOT STARTED` | Belum dikerjakan |
| `BLOCKED` | Butuh input pemilik / akses / tinjauan hukum / infrastruktur |

**Bukti agregat Batch 4.5:** `scripts/verify-batch45.mjs` (DB) **16/16 PASS**, `scripts/verify-batch45-http.mjs` (HTTP/RBAC) **18/18 PASS**, neraca saldo per tenant seimbang (D = K), rantai hash audit utuh.

| ID | Domain | Kapabilitas (benchmark) | Status MHUTU | Modul | Bukti / Catatan |
|---|---|---|---|---|---|
| F001 | ERP & Data Core | Satu sumber data lintas modul | DONE & VERIFIED | Seluruh /app | Satu DB, canonical publicId; uji isolasi tenant UJI-3 |
| F002 | ERP & Data Core | Dashboard per peran | DONE & VERIFIED | /app (dashboard) | Peran-specific nav (RBAC) + KPI; H-4/H-9..H-12 |
| F003 | ERP & Data Core | Konfigurasi sistem per tenant | IMPLEMENTED, NOT VERIFIED | settings demo | Tenant model + settings dasar; versioning config = Fase lanjut |
| F004 | Transactions | Unified transaction flow | DONE & VERIFIED | Booking engine | quote→booking→invoice→payment; ADR-005, state machine |
| F005 | Transactions | Kategori layanan (umrah, hotel, dll.) | IMPLEMENTED, NOT VERIFIED | Package (type) | Tipe paket ada; katalog multi-jasa penuh = Fase 10/11 |
| F006 | Transactions | Order→DP→payment→komisi→jurnal | DONE & VERIFIED | Keuangan/Komisi | UJI-1 ledger seimbang; ADR-009/010/011 |
| F007 | Transactions | Seat availability & anti-oversell | IMPLEMENTED, NOT VERIFIED | Departure | capacity/reserved + CHECK MySQL; uji concurrency = Fase 25 |
| F008 | Finance | Jurnal otomatis double-entry | DONE & VERIFIED | Journal engine | UJI-1; posting immutable + reversal (ADR-007) |
| F009 | Finance | Laporan keuangan dari ledger | DONE & VERIFIED | /app/laporan | Neraca saldo CSV + drill; totals = trial balance (UJI-1) |
| F010 | Finance | Per-departure P&L / budget vs actual | IMPLEMENTED, NOT VERIFIED | Laporan | Costing dasar ada; committed/accrual/variance penuh = Fase 15 |
| F011 | Finance | FX lock & revaluasi | IMPLEMENTED, NOT VERIFIED | Pemasok (kurs lock ADR-014) | Kurs lock PO; revaluasi formal = Fase 15 |
| F012 | Finance | Anomaly/audit flags | IMPLEMENTED, NOT VERIFIED | Notifikasi/Rekonsiliasi | Eksepsi pembayaran terdeteksi; queue disposition = Fase 15/22 |
| F013 | Finance | Cash forecast 13 minggu | DONE & VERIFIED | /app/proyeksi (ADR-4.5) | Inflow/outflow deterministik + asumsi eksplisit; H-4 |
| F014 | Finance | Bank/EDC fees & settlement rekonsiliasi | IMPLEMENTED, NOT VERIFIED | Keuangan | Rekonsiliasi manual + eksepsi; fee engine = Fase 13/15 |
| F015 | Inventory | Purchase, stock card, multi-gudang | NOT STARTED | — | Fase 16 |
| F016 | Inventory | Readiness forecast & alokasi biaya | NOT STARTED | — | Fase 16 |
| F017 | CRM | Lead source, owner, pipeline | DONE & VERIFIED | /app/leads | State machine lead + konversi (audit trail) |
| F018 | CRM | Lead scoring, bulk reassignment | IMPLEMENTED, NOT VERIFIED | Leads | Reassignment ada; scoring explainable = Fase 9 lanjut |
| F019 | CRM | Reminder, broadcast, alumni segment | IMPLEMENTED, NOT VERIFIED | Notifikasi (in-app) | Kanal WA/email/SMS + consent + suppression = Fase 20 |
| F020 | HRIS | Presensi QR & validasi lokasi | NOT STARTED | — | Fase 21 (privasi dulu) |
| F021 | HRIS | Work plan, payroll & jurnal | NOT STARTED | — | Fase 21 (setelah review hukum payroll) |
| F022 | HRIS | AI rekrutmen | NOT STARTED | — | Fase 21/23 (fairness review) |
| F023 | Operations | Departure command center + H-minus | DONE & VERIFIED | /app/keberangkatan | ReadinessCheck per cek; keputusan gate UJI-4 |
| F024 | Operations | Peringatan paspor/dokumen | DONE & VERIFIED | Jamaah/Kepatuhan | Expiry date + peringatan; sumber aturan = Policy Engine |
| F025 | Operations | Manifest, rooming, bus, ekspor | IMPLEMENTED, NOT VERIFIED | Keberangkatan | Rooming notes; manifest berversi + konflik = Fase 14 |
| F026 | Operations | QR bagasi & chain-of-custody | NOT STARTED | — | Fase 14/19 (PWA scanner) |
| F027 | Operations | Survei kepuasan pasca-perjalanan | NOT STARTED | — | Fase 14/22 |
| F028 | Operations | Ekspor format regulator (tanpa scraping) | DESIGNED | docs | Adapter resmi hanya bila diotorisasi; jalur manual didokumentasikan |
| F029 | Sales Network | Hierarki cabang-agen | DONE & VERIFIED | Agent | Tenant-safe visibility; uji RBAC H-9..H-12 |
| F030 | Sales Network | Komisi bertingkat + milestone | DONE & VERIFIED | Komisi (ADR-012) | Tiered + PPh 23 + slip; runtime teruji Batch 4 |
| F031 | Sales Network | Portal agen, deposit, reward | IMPLEMENTED, NOT VERIFIED | Portal (basis) | Basis portal ada; reward/points ledger = Fase 17/18 |
| F032 | BI | Custom report + ekspor | DONE & VERIFIED | /app/laporan + /api/export | CSV neraca/jurnal/komisi/pajak + bundel JSON |
| F033 | BI | Profil & repeat behavior jamaah | IMPLEMENTED, NOT VERIFIED | Analitik | Cohort dasar; privacy threshold = Fase 22 |
| F034 | BI | Variance volume/mix/price | NOT STARTED | — | Fase 22 (deterministik + formula versi) |
| F035 | BI | Executive health score | IMPLEMENTED, NOT VERIFIED | Dashboard/Analitik | KPI per peran; scorecard explainable = Fase 22 |
| F036 | BI | Rencana kerja tahunan (PESTEL dll.) | NOT STARTED | — | Fase 22/26 (UMEA/G sebagai lensa — bobot UMI rahasia) |
| F037 | Payments | VA per jamaah & intent | IMPLEMENTED, NOT VERIFIED | Receipt (channel/providerRef) | Adapter VA resmi butuh perjanjian bank = BLOCKED eksternal |
| F038 | Payments | Multi-metode pembayaran | IMPLEMENTED, NOT VERIFIED | Receipt | channel: transfer/VA/tunai/gateway (demo) |
| F039 | Payments | Notifikasi & status server-authoritative | DONE & VERIFIED | Keuangan/Portal | Portal menampilkan hanya status terverifikasi server |
| F040 | Website | White-label site dari katalog | DESIGNED | docs | Phase 18 (satu katalog → web + admin) |
| F041 | Mobile | PWA jamaah/agen | IMPLEMENTED, NOT VERIFIED | /portal | Portal mobile-first; PWA manifest + offline-safe = Fase 19 |
| F042 | Mobile | Self-service upload & bukti bayar | IMPLEMENTED, NOT VERIFIED | Vault/Portal | Upload ke vault privat + magic bytes + signed URL |
| F043 | Mobile | Konten ibadah offline | DESIGNED | docs | Review ulama + lisensi konten dulu |
| F044 | TGS | Live audio TGS | DESIGNED (defer) | docs | Shared hosting tidak layak; WebRTC managed = Fase 26+ |
| F045 | Marketing | Broadcast compliant | IMPLEMENTED, NOT VERIFIED | Notifikasi (stub) | Consent + suppression + provider resmi = Fase 20 |
| F046 | Knowledge | SOP/QMS berversi | DESIGNED | docs/project | 12 dokumen dasar dibuat; SOP asli MHUTU = Fase 21 |
| F047 | AI | Q&A data role-scoped | DONE & VERIFIED | /app/tanya (ADR-018) | Deterministik + sitasi + abstain + role gate (H-11) |
| F048 | AI | Draft aksi + approval manusia | DESIGNED | ADR-018(e) | Phase 23 — AI gateway + dual approval |
| F049 | AI | Asisten kanal (Telegram dll.) | NOT STARTED | — | Fase 23 (bot identity + revocation) |
| F050 | Security | RBAC, backup, masking pra-AI | DONE & VERIFIED | Seluruh /app | RBAC deny-by-default (H-1..H-12), vault privat, rantai hash; MFA = produksi |
| F051 | Customer Success | Onboarding & pelatihan | DESIGNED | docs/project/12 | Playbook disusun; pelatihan nyata saat pilot |
| F052 | Service Assurance | SLA/garansi tertulis | DESIGNED | docs/project/12 | Hanya dijanjikan setelah terukur & legal review |
| F053 | Market | Harga/langganan | DESIGNED | docs/project/02 | Studi harga independen — meniru harga kompetitor dilarang |
| F054 | Data Portability | Ekspor portabel + checksum | DONE & VERIFIED | /api/export?jenis=bundel | mhutu-export-v1 manifest + sha256 (H-6..H-8) |
| F055 | Compliance | Policy engine yurisdiksi | DONE & VERIFIED | Kepatuhan (ADR-017) | Registry berversi + status efektif (UJI-5) + dampak |

## Mesin Diferensiasi MHUTU (blueprint §5) — status Batch 4.5

| Mesin | Status | Catatan |
|---|---|---|
| 5.1 Policy & Compliance Engine | DONE & VERIFIED | Registry berversi, status efektif deterministik, peta dampak, jadwal review |
| 5.2 Departure Assurance (hard gates) | DONE & VERIFIED | Gate mengalahkan persentase (UJI-4); simulasi keterlambatan pemasok |
| 5.3 Financial Truth | DONE & VERIFIED (intisari) | Ledger seimbang + refund multi-approval + proyeksi kas 13M + asumsi eksplisit; pemisahan dana titipan penuh = Fase 15 |
| 5.4 Supplier Reliability | DONE & VERIFIED | PO + kurs lock + SLA dari bukti + konsentrasi risiko + sampel minimum |
| 5.5 Evidence & Case Management | DONE & VERIFIED | Kasus append-only + resolusi wajib + audit rantai hash tamper-evident |
| 5.6 Accessible Pilgrim Care | IMPLEMENTED, NOT VERIFIED | Portal jamaah server-authoritative; senior-mode & caregiver penuh = Fase 19 |
| 5.7 Interoperability & Portability | DONE & VERIFIED (ekspor) | mhutu-export-v1 + checksum; adapter versi = Fase 24 |

## Status 12 Dokumen Dasar (Master Prompt §7)

Lihat `docs/project/` — 12 dokumen wajib tersedia (kondisi awal, berversi).

*Terakhir diperbarui: 18 Desember 2026 — Batch 4.5.*
