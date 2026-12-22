# MHUTU — Feature Status Matrix (Benchmark 55 Fitur)

Matriks status terhadap *MHUTU/Erahajj Public Feature Benchmark* (59 baris terpetakan — 55 fitur benchmark + 4 baris SaaS Ops & Governance Batch 10). **Tidak ada klaim tanpa bukti** — setiap baris memakai kosakata status OMNIMASTER:

| Label | Makna |
|---|---|
| `DONE & VERIFIED` | Diimplementasikan + diuji; bukti ada (script/halaman/E2E) |
| `IMPLEMENTED, NOT VERIFIED` | Kode ada; pengujian runtime/acceptance belum lengkap |
| `DESIGNED` | Spesifikasi/alur/model saja |
| `NOT STARTED` | Belum dikerjakan |
| `BLOCKED` | Butuh input pemilik / akses / tinjauan hukum / infrastruktur |

**Bukti agregat Batch 4.5:** `scripts/verify-batch45.mjs` (DB) **16/16 PASS**, `scripts/verify-batch45-http.mjs` (HTTP/RBAC) **18/18 PASS**, neraca saldo per tenant seimbang (D = K), rantai hash audit utuh.

**Bukti agregat Batch 5:** `scripts/verify-batch5.mjs` (DB) **27/27 PASS**, `scripts/verify-batch5-http.mjs` (HTTP/RBAC) **30/30 PASS** — meliputi config berversi, invariant kartu stok, checksum manifest, rantai kustodi bagasi, agregat survei, revaluasi kurs, fee, anomali, broadcast consent, dekomposisi varians, SOP, isolasi tenant, RBAC 6 kasus, katalog publik, portal agen.

| ID | Domain | Kapabilitas (benchmark) | Status MHUTU | Modul | Bukti / Catatan |
|---|---|---|---|---|---|
| F001 | ERP & Data Core | Satu sumber data lintas modul | DONE & VERIFIED | Seluruh /app | Satu DB, canonical publicId; uji isolasi tenant UJI-3 |
| F002 | ERP & Data Core | Dashboard per peran | DONE & VERIFIED | /app (dashboard) | Peran-specific nav (RBAC) + KPI; H-4/H-9..H-12 |
| F003 | ERP & Data Core | Konfigurasi sistem per tenant | DONE & VERIFIED | /app/pengaturan (ADR-019) | ConfigItem berversi; resolusi versi efektif teruji (B-3a..c); koreksi tidak mengubah baris lama |
| F004 | Transactions | Unified transaction flow | DONE & VERIFIED | Booking engine | quote→booking→invoice→payment; ADR-005, state machine |
| F005 | Transactions | Kategori layanan (umrah, hotel, dll.) | DONE & VERIFIED | Package + /katalog/[slug] (F040) | Tipe paket + katalog publik white-label dari satu sumber; render publik teruji (H2-4a..c) |
| F006 | Transactions | Order→DP→payment→komisi→jurnal | DONE & VERIFIED | Keuangan/Komisi | UJI-1 ledger seimbang; ADR-009/010/011 |
| F007 | Transactions | Seat availability & anti-oversell | DONE & VERIFIED | Departure + Katalog | sisa kursi tampil dari reserved nyata; anti-oversell teruji Batch 1; concurrency lintas-server = Fase 25 (MySQL) |
| F008 | Finance | Jurnal otomatis double-entry | DONE & VERIFIED | Journal engine | UJI-1; posting immutable + reversal (ADR-007) |
| F009 | Finance | Laporan keuangan dari ledger | DONE & VERIFIED | /app/laporan | Neraca saldo CSV + drill; totals = trial balance (UJI-1) |
| F010 | Finance | Per-departure P&L / budget vs actual | DONE & VERIFIED | /app/laporan | Pendapatan=alokasi terekonsiliasi, biaya=PO×kurs lock, budget=harga×kapasitas; B-16 |
| F011 | Finance | FX lock & revaluasi | DONE & VERIFIED | Keuangan (ADR-020) | FxRate berversi + RevaluationRun + jurnal FX berimbang; eksposur 100.500 SAR → rugi 5.025.000 teruji (B-9) |
| F012 | Finance | Anomaly/audit flags | DONE & VERIFIED | Keuangan (ADR-020) | Deteksi DUP_PEMBAYARAN & REF_DUPLIKAT deterministik; tanpa false positive pada seed (B-11a..d); keputusan manusia teraudit |
| F013 | Finance | Cash forecast 13 minggu | DONE & VERIFIED | /app/proyeksi (ADR-4.5) | Inflow/outflow deterministik + asumsi eksplisit; H-4 |
| F014 | Finance | Bank/EDC fees & settlement rekonsiliasi | DONE & VERIFIED | Keuangan | FeeSchedule per kanal + simulasi net settlement (B-10); integrasi mutasi bank nyata = Fase 13 |
| F015 | Inventory | Purchase, stock card, multi-gudang | DONE & VERIFIED | /app/inventaris (ADR-021 + ADR-040 Batch 9) | Append-only + qtyOnHand == Σ movement; Batch 9: multi-gudang (saldo per gudang = Σ movement bertanda), TRANSFER_OUT/IN, stock opname → PENYESUAIAN, saran reorder (W1–W6, H9-26..30) |
| F016 | Inventory | Readiness forecast & alokasi biaya | DONE & VERIFIED | /app/inventaris | KitRequirement × jamaah terkonfirmasi; kekurangan ≤30 hari ditandai (B-5a/b); alokasi biaya HPP tampil |
| F017 | CRM | Lead source, owner, pipeline | DONE & VERIFIED | /app/leads | State machine lead + konversi (audit trail) |
| F018 | CRM | Lead scoring, bulk reassignment | DONE & VERIFIED | /app/leads (ADR-022) | Skor 0–100 dengan 5 faktor terlihat (formula v1); bulk reassignment ada; verifikasi via mirror fungsi murni |
| F019 | CRM | Reminder, broadcast, alumni segment | DONE & VERIFIED (in-app) | /app/notifikasi (ADR-023) | Broadcast consent-aware: audiens = consent ∩ kontak; suppressed terhitung (B-12); WA/email = stub adapter Fase 20 |
| F020 | HRIS | Presensi QR & validasi lokasi | DONE & VERIFIED | /app/hris (ADR-041) | QR/manual unik per hari; PRIVACY-FIRST: tanpa GPS wajib — lokasi bebas-teks hanya dengan consent eksplisit; guard teruji (H-*) |
| F021 | HRIS | Payroll & jurnal | DONE & VERIFIED (format umum) | /app/hris (ADR-041) | Draft→posting immutable; jurnal berimbang DR 5-5500 / CR 2-2500 + 2-2600 + 1-1000; TER diisi pengguna dari tabel resmi (sistem tidak menebak); disclaimer BUKAN nasihat pajak; review hukum tetap disarankan sebelum produksi |
| F022 | HRIS | Skrining kandidat deterministik | DONE & VERIFIED | /app/hris (ADR-041) | Fairness guard: ATRIBUT_TERLARANG (usia/gender/agama/suku) ditolak; bobot terbuka 40/30/30; keputusan tetap manusia; teruji mirror (H5/H6) |
| F023 | Operations | Departure command center + H-minus | DONE & VERIFIED | /app/keberangkatan | ReadinessCheck per cek; keputusan gate UJI-4 |
| F024 | Operations | Peringatan paspor/dokumen | DONE & VERIFIED | Jamaah/Kepatuhan | Expiry date + peringatan; sumber aturan = Policy Engine |
| F025 | Operations | Manifest, rooming, bus, ekspor | DONE & VERIFIED | /app/keberangkatan/[id]/manifest + /app/rooming (ADR-024, ADR-031, ADR-035) | ManifestVersion snapshot + checksum + konflik C1–C3 (B-6a..c); Batch 7: rooming kamar + bus kapasitas keras (H7-14..19); Batch 8: auto-assign per gender (tanpa-gender dilewati, tak ditebak) + duplikasi antar keberangkatan (usulan awal, bukan override) + fix konsistensi booking draft (R5–R10, H8-18..H8-22) |
| F026 | Operations | QR bagasi & chain-of-custody | DONE & VERIFIED | Manifest + /app/scan-bagasi (ADR-024, ADR-031) | BagTag QR SVG + BagScan append-only; rantai wajib teruji (B-7); Batch 7: scanner kamera BarcodeDetector + fallback manual + senior-mode (H7-22..24) |
| F027 | Operations | Survei kepuasan pasca-perjalanan | DONE & VERIFIED | /app/survei | Skor 1–5 dijaga server; agregat per keberangkatan (B-8); audit + outbox per respons |
| F028 | Operations | Ekspor format regulator (tanpa scraping) | DONE & VERIFIED (format umum MHUTU) | /api/export?jenis=manifest_regulator | Peta kolom terdokumentasi + paspor ter-mask; teruji (H2-5b); adapter format resmi tetap BLOCKED sampai diotorisasi |
| F029 | Sales Network | Hierarki cabang-agen | DONE & VERIFIED | Agent | Tenant-safe visibility; uji RBAC H-9..H-12 |
| F030 | Sales Network | Komisi bertingkat + milestone | DONE & VERIFIED | Komisi (ADR-012, ADR-032, ADR-034) | Tiered + PPh 23 + slip (Batch 4); strukturen maks 3 level anti-siklus (Batch 7); perubahan struktur kini lewat approval DIREKTUR ≠ pengusul — anti-siklus divalidasi ulang saat approval (H8-6..H8-17) |
| F031 | Sales Network | Portal agen, deposit, reward | DONE & VERIFIED (komisi+target) | /portal/agen | Login agen (kode+HP) server-authoritative; komisi+target+slip tampil (H2-6c); deposit/reward ledger = Fase 17/18 |
| F032 | BI | Custom report + ekspor | DONE & VERIFIED | /app/laporan + /api/export | CSV neraca/jurnal/komisi/pajak/spt23/struktur_compliance + bundel JSON mhutu-export-v1 (68 kumpulan entitas, sha256) |
| F033 | BI | Profil & repeat behavior jamaah | DONE & VERIFIED | /app/analitik | Repeat purchase dari BookingPilgrim (≥2 booking); agregat tanpa kontak |
| F034 | BI | Variance volume/mix/price | DONE & VERIFIED | /app/analitik (ADR-022) | Dekomposisi ΔV·P0 + V1·ΔP identitas eksak tanpa sisa (B-13); mix = Fase 22 lanjut |
| F035 | BI | Executive health score | DONE & VERIFIED | /app/analitik | Komposit 5 komponen bobot TERBUKA (30/25/20/15/10) + catatan per faktor — berkebalikan dengan skor industri yang bobotnya rahasia |
| F036 | BI | Rencana kerja tahunan (PESTEL) | DONE & VERIFIED | /app/perencanaan (ADR-043) | Target bulanan × produk vs aktual receipt nyata; lensa PESTEL BOBOT TERBUKA Σ=100 (validasi server); skor = Σ(w×s)/100 explainable; tanpa bobot rahasia industri |
| F037 | Payments | VA per jamaah & intent | IMPLEMENTED, NOT VERIFIED | Receipt (channel/providerRef) | Adapter VA resmi butuh perjanjian bank = BLOCKED eksternal |
| F038 | Payments | Multi-metode pembayaran | IMPLEMENTED, NOT VERIFIED | Receipt | channel: transfer/VA/tunai/gateway (demo) |
| F039 | Payments | Notifikasi & status server-authoritative | DONE & VERIFIED | Keuangan/Portal | Portal menampilkan hanya status terverifikasi server |
| F040 | Website | White-label site dari katalog | DONE & VERIFIED (halaman publik) | /katalog/[slug] | Katalog publik tanpa sesi; sisa kursi dari data nyata; 404 slug tak dikenal (H2-4a..c); custom domain tenant = Phase 18 |
| F041 | Mobile | PWA jamaah/agen | DONE & VERIFIED (PWA manifest) | /portal + manifest.webmanifest | Portal mobile-first + manifest + ikon; service worker offline penuh = Fase 19 |
| F042 | Mobile | Self-service upload & bukti bayar | DONE & VERIFIED | /portal/dashboard (ADR-025) | Upload via portal → brankas privat: magic bytes + EICAR + sha256 + audit PORTAL_UPLOAD; verifikasi staf menyusul di checklist |
| F043 | Mobile | Konten ibadah offline | DESIGNED | docs | Review ulama + lisensi konten dulu |
| F044 | TGS | Live audio TGS | DESIGNED (defer) | docs | Shared hosting tidak layak; WebRTC managed = Fase 26+ |
| F045 | Marketing | Broadcast compliant | DONE & VERIFIED (in-app; WA/email stub) | /app/notifikasi (ADR-023) | Consent + suppression + jendela jadwal; provider resmi WA/email = Fase 20 (stub tidak mengirim) |
| F046 | Knowledge | SOP/QMS berversi | DONE & VERIFIED (SIPD tenant) | /app/sop (ADR-026) | SopDocument berversi: draft→efektif→dicabut; tepat 1 efektif per kode (B-14); supersede otomatis |
| F047 | AI | Q&A data role-scoped | DONE & VERIFIED | /app/tanya (ADR-018) | Deterministik + sitasi + abstain + role gate (H-11) |
| F048 | AI | Draft aksi + approval manusia | DONE & VERIFIED (mesin aturan) | /app/tanya (ADR-027) | 3 aturan deterministik (R1 invoice, R2 kebijakan, R3 stok); eksekusi wajib persetujuan DIREKTUR; bahan aturan nyata (B-15); LLM gateway = Phase 23 |
| F049 | AI | Asisten kanal (Telegram dll.) | NOT STARTED | — | Fase 23 (bot identity + revocation) |
| F050 | Security | RBAC, backup, masking pra-AI | DONE & VERIFIED | Seluruh /app | RBAC deny-by-default (H-1..H-12), vault privat, rantai hash; MFA = produksi |
| F051 | Customer Success | Onboarding & pelatihan | DONE & VERIFIED (checklist sistem) | /app/pengaturan (ADR-019) | 6 langkah onboarding baku; penuntasan teraudit; pelatihan manusia nyata saat pilot |
| F052 | Service Assurance | SLA/garansi tertulis | DESIGNED | docs/project/12 | Hanya dijanjikan setelah terukur & legal review |
| F053 | Market | Harga/langganan | DESIGNED | docs/project/02 | Studi harga independen — meniru harga kompetitor dilarang |
| F054 | Data Portability | Ekspor portabel + checksum | DONE & VERIFIED | /api/export?jenis=bundel | mhutu-export-v1 manifest + sha256 (H-6..H-8); Batch 8: gap ditutup — seluruh tabel tenant Batch 4.5–8 ikut (45 kumpulan entitas, H8-28..H8-30) |
| F055 | Compliance | Policy engine yurisdiksi | DONE & VERIFIED | Kepatuhan (ADR-017) | Registry berversi + status efektif (UJI-5) + dampak |
| F056 | SaaS Ops | Langganan & kuota tenant (P22) | DONE & VERIFIED | /app/langganan (ADR-044) | Katalog paket di DB; langganan berversi (tepat 1 aktif); guard kuota booking di server action; metering ambang 80% terbuka; ubah paket hanya DIREKTUR (H10-*) |
| F057 | Data Governance | Retensi & purge teraudit | DONE & VERIFIED | /app/audit + /api/cron/purge (ADR-045) | Hanya data siklus pendek; tabel immutable eksplisit; jejak RetentionRun append-only; cron idempoten 503/401/405; purge manual DIREKTOR; rantai audit terbukti utuh setelah purge |
| F058 | Security | Hardening otomatis: IDOR + concurrency | DONE & VERIFIED | scripts/verify-batch10-http.mjs (ADR-046) | IDOR lintas-tenant 4 arah → 404; concurrency 10 paralel pada 3 kursi → tepat 3 sukses / 7 oversell / reserved=3 |
| F059 | SaaS Ops | Ekspor langganan & retensi (CSV) | DONE & VERIFIED | /api/export (Batch 10) | jenis=langganan (RBAC langganan) & jenis=retensi (RBAC audit); BOM + `;` untuk Excel ID |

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

*Terakhir diperbarui: 18 Desember 2026 — Batch 5 (penyempurnaan benchmark: 23 baris status naik, semua dengan bukti verifikasi).*

## Beyond benchmark — Batch 6 (kanal produksi & luring, ADR-028..030)

| Item | Status | Modul | Bukti / Catatan |
|---|---|---|---|
| OTP produksi portal jamaah & agen (dua langkah, hash timing-safe + AES-GCM, TTL 5 menit, single-use, maks 3 percobaan, rate limit 3/10 menit) | DONE & VERIFIED | `/portal` + `PortalOtp` (ADR-028) | B6-1..B6-9 PASS; H6-1..H6-5 PASS; baseline MySQL `portal_otps` (50 tabel) |
| PWA offline penuh (service worker network-first + fallback offline.html; aset statis cache-first) | DONE & VERIFIED | `public/sw.js` + `SwRegister` (ADR-029) | B6-15 PASS; H6-6/H6-7 PASS |
| Adapter notifikasi email/WA + pengurasan outbox via cron (dry-run eksplisit, ulang/dead_letter) | DONE & VERIFIED | `notifikasi-adapter.ts` + `/api/cron/outbox` (ADR-030) | B6-12..B6-14 PASS; H6-8..H6-11 PASS (401/200/405) |
| Adapter dengan kredensial nyata (SMTP/gateway WA) | DESIGNED (menunggu hosting & provider) | jalur worker siap | kredensial hanya env; putuskanOutbox sudah menangani ulang/backoff |
| Integrasi partner resmi (VA bank, dsb.) | DESIGNED / BLOCKED eksternal | — | perjanjian bank/gateway dulu |

*Terakhir diperbarui: 18 Desember 2026 — Batch 6 (OTP produksi, PWA offline, adapter notifikasi + cron outbox — 121 PASS total proyek).*

## Ditambahkan Batch 8 (ADR-034..036 — approval & rooming cerdas)

| Kapabilitas | Status | Modul | Bukti |
|---|---|---|---|
| Approval workflow perubahan struktur komisi (pemisahan tugas; penyetujui ≠ pengusul; anti-siklus divalidasi ulang saat approval) | DONE & VERIFIED | /app/komisi/struktur + `CommissionChangeRequest` (ADR-034) | H8-6..H8-17 PASS (usulan→duplikat ditolak→peran→setujui; siklus & self-approval ditolak server; audit hash-chain) |
| Laporan kepatuhan MLM deterministik (5 pemeriksaan explainable + CSV ber-disclaimer) | DONE & VERIFIED | /app/komisi/struktur + /api/export?jenis=struktur_compliance (ADR-034) | K1–K4 PASS; H8-26 FIN 200 / H8-27 SALES 403 |
| Auto-assign kamar per gender (tanpa-gender dilewati, tidak ditebak) | DONE & VERIFIED | /app/rooming (ADR-035) | R5–R9 PASS (2L/2P terpisah; idempoten; hard limit tetap); H8-20 no-op di keberangkatan penuh |
| Duplikasi rooming antar keberangkatan (usulan awal, bukan override) | DONE & VERIFIED | /app/rooming (ADR-035) | R10 PASS; H8-22 duplikasi ke diri sendiri ditolak |
| Cetak SPT Masa PPh 23 print-view (CSS print A4, tanpa dependensi PDF) | DONE & VERIFIED | /app/pajak/spt23/cetak (ADR-036) | H8-23..H8-25 PASS (FIN 200/OPS 403; parameter masa) |
| Bundel portabilitas lengkap seluruh tabel tenant Batch 4.5–8 | DONE & VERIFIED | /api/export?jenis=bundel (F054 diperlengkapi) | H8-28..H8-30 PASS (45 kumpulan entitas + sha256) |

## Ditambahkan Batch 9 — CRM/ERP FULL POWER (ADR-037..043, tanpa dependensi hosting)

| Kapabilitas | Status | Modul | Bukti |
|---|---|---|---|
| AR/AP & aging (umur piutang/utang 0/1–30/31–60/61–90/>90) + pembayaran pemasok jurnal berimbang + aktivitas penagihan | DONE & VERIFIED | /app/ar-ap (ADR-037) | A1–A4 PASS; H9-14..20 PASS (bayar → jurnal SUPPLIER_PAYMENT; melebihi outstanding ditolak; SALES 403; restore posisi seed) |
| Aset tetap & penyusutan garis lurus (monthlyAmount snapshot; run unik per periode) | DONE & VERIFIED | /app/aset (ADR-038) | D1–D4 PASS (bus = 11.666.667/bln; run = Σ monthly; jurnal DR 5-5400 = CR 1-1400); HTTP render + e2e |
| Pengadaan closed-loop: PO bergaris → GR parsial (hard limit kumulatif) → faktur → THREE-WAY MATCH toleransi 0 | DONE & VERIFIED | /app/pengadaan (ADR-039) | P1–P9 PASS (mismatch harga/qty>GR/GR>PO; partial sah); H9-26..30 (GR parsial sah, lebih dari PO ditolak, movemen otomatis, restore invariant) |
| Multi-gudang + transfer + stock opname + reorder | DONE & VERIFIED | /app/inventaris (ADR-040) | W1–W6 PASS (saldo per gudang + legacy = global; opname → PENYESUAIAN append-only) |
| HRIS privacy-first: karyawan ter-mask, presensi (tanpa GPS wajib + consent), cuti inklusif, payroll TER, skrining fairness | DONE & VERIFIED | /app/hris (ADR-041) | H1–H10 PASS; H9-21..25 (posting payroll jurnal 4 arah berimbang; immutable; OPERASIONAL tidak melihat gaji; err=rbac) |
| CRM aktivitas terpadu (follow-up/penagihan) + Contact 360 + win/loss + referral | DONE & VERIFIED | /app/crm (ADR-042) | C1–C2 PASS; H9-31..33 (selesai tanpa outcome ditolak; ber-outcome teraudit) |
| Rencana kerja tahunan explainable (PESTEL bobot terbuka) | DONE & VERIFIED | /app/perencanaan (ADR-043) | R1–R4 PASS (Σ bobot = 100; skor 3.45 = Σ(w×s)/100); H9-34..36 (bobot ≠ 100 ditolak server) |
| Ekspor CSV baru ar_ap/aset/pengadaan/payroll/perencanaan + bundel 66 entitas | DONE & VERIFIED | /api/export (F054 diperlengkapi) | H9-37..47 PASS (payroll SALES/OPS 403; bundel = 66 kumpulan entitas + sha256) |

**Bukti agregat Batch 9:** `scripts/verify-batch9.mjs` (DB) **49/49 PASS**, `scripts/verify-batch9-http.mjs` (HTTP/RBAC/e2e + snapshot-restore) **49/49 PASS** — total proyek **338 PASS (DB 172 + HTTP 166)**, 74 model + 75 tabel MySQL.

*Terakhir diperbarui: 20 Desember 2026 — Batch 9 (CRM/ERP full power: AR/AP aging, aset & penyusutan, pengadaan 3-way match, multi-gudang & opname, HRIS privacy-first, CRM aktivitas & 360, rencana PESTEL — 338 PASS total proyek: DB 172 + HTTP 166).*

## Ditutup di Batch 11 — Keamanan Kredensial & Arsip Audit (ADR-047..048)

| F | Domain | Fitur | Status | Lokasi | Bukti |
|---|---|---|---|---|---|
| F060 | Security | MFA TOTP untuk DIREKTUR/FINANCE (provisioning QR, anti-replay, kode cadangan sekali-pakai) | DONE & VERIFIED | `/app/keamanan` (ADR-047) | V1–V5 PASS (10 vektor RFC 4226); H11-14..24 (mfa_perlu/salah/valid/replay/cadangan); H11-25..31 (provisioning e2e via server action) |
| F061 | Security | Kebijakan kata sandi P23 + riwayat append-only | DONE & VERIFIED | `/app/keamanan` (ADR-047) | P1–P7 PASS (7 aturan); H11-7..13 (lemah→rincian; sah→riwayat 1 baris; pakai-ulang ditolak) |
| F062 | Governance | Arsip audit bundel terpisah (snapshot rentang + sha256 + jangkar) | DONE & VERIFIED | `/app/audit` + `/api/export?jenis=arsip_audit` (ADR-048) | A5–A7 PASS; H11-32..38 (buat/duplikat/SALES-deny/CSV/bundel 69) |
| F063 | Governance | Uji skala rantai audit 5.200 event + tamper-detection tepat entryNo | DONE & VERIFIED | `scripts/verify-batch11.mjs` (ADR-048) | A1–A4 PASS (verifikasi penuh < 0,1 dtk; restore re-runnable) |

**Bukti agregat Batch 11:** `scripts/verify-batch11.mjs` (DB) **39/39 PASS**, `scripts/verify-batch11-http.mjs` (HTTP/e2e) **38/38 PASS** — total proyek **469 PASS (DB 237 + HTTP 232)**, 80 model + 81 tabel MySQL, bundel 69 entitas.

*Terakhir diperbarui: 20 Desember 2026 — Batch 11 (MFA TOTP RFC 6238, kebijakan sandi P23, arsip audit bundel terpisah, uji skala 5.200 event — 469 PASS total proyek).*

## Ditutup di Batch 14 — Hardening Sesi (ADR-051)

| F | Domain | Fitur | Status | Lokasi | Bukti |
|---|---|---|---|---|---|
| F064 | Security | Sesi signed-token server-side (token 256-bit + HMAC-SHA256, hash-only di DB) | DONE & VERIFIED | `src/lib/sesi.ts` + `/masuk` (ADR-051) | S14-04..22 (kripto, P2002, 12 jam, fail-closed); H14-2..8 (format cookie, HttpOnly/Lax/Max-Age 43200, legacy/tamper/unknown ditolak) |
| F065 | Security | Daftar perangkat aktif + pencabutan satuan/lainnya anti-IDOR | DONE & VERIFIED | `/app/keamanan` (ADR-051) | S14-23..26; H14-9..18 (3 sesi tampil + label UA, cabut lainnya n=2 teraudit, sesi FINANCE tak dapat dicabut DIREKTUR) |
| F066 | Security | Rotasi token saat kredensial berubah (ganti sandi → perangkat ini tetap masuk, lainnya dicabut) | DONE & VERIFIED | `gantiKataSandi` (ADR-051) | S14-27..28 (token lama mati, baru hidup, createdAt tetap); H11-9b (cookie rotasi diterbitkan e2e) |
| F067 | Governance | Audit lifecycle sesi berantai hash (SESSION_CREATED/ROTATED/REVOKED/REVOKED_OTHERS) | DONE & VERIFIED | `logAudit` tenant | H14-4, H14-15, H14-23 (SESSION_CREATED tumbuh append-only) |

**Bukti agregat Batch 14:** `scripts/verify-batch14.mjs` (DB) **37/37 PASS**, `scripts/verify-batch14-http.mjs` (HTTP/e2e) **23/23 PASS** — total proyek **530 PASS (DB 274 + HTTP 256)**, 81 model + 82 tabel MySQL, bundel 69 entitas.

*Terakhir diperbarui: 22 Desember 2026 — Batch 14 (sesi signed-token + rotasi + daftar perangkat aktif + fail-closed cookie legacy — 530 PASS total proyek).*
