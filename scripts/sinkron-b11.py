#!/usr/bin/env python3
# Sinkronisasi dokumen Batch 11 — README, FEATURE_STATUS, MASTER_BACKLOG,
# DECISION_LOG, AI_PROJECT_STATE, docs/index.html (demo Pages)
import re, io

def baca(p): return io.open(p, encoding="utf-8").read()
def tulis(p, s): io.open(p, "w", encoding="utf-8").write(s)

# ============ README.md ============
r = baca("README.md")
ganti = [
  # angka agregat
  ("55+Fitur+Benchmark+%C2%B7+48+DONE+%26+VERIFIED+%C2%B7+392+Uji+PASS",
   "55+Fitur+Benchmark+%C2%B7+48+DONE+%26+VERIFIED+%C2%B7+469+Uji+PASS"),
  ("Uji_Verifikasi-392_PASS-10B981", "Uji_Verifikasi-469_PASS-10B981"),
  ("Keputusan_ADR-43-EC4899", "Keputusan_ADR-45-EC4899"),
  ("(392 PASS)](#11--verifikasi--kualitas--bukti-bukan-klaim)", "(469 PASS)](#11--verifikasi--kualitas--bukti-bukan-klaim)"),
  ("## 🧪 11 · Verifikasi & Kualitas — 392 PASS", "## 🧪 11 · Verifikasi & Kualitas — 469 PASS"),
  ("= 194 PASS (HTTP) — total 392 PASS", "= 232 PASS (HTTP) — total 469 PASS"),
  ("18 + 30 + 13 + 25 + 31 + 49 + 28 = 194 PASS", "18 + 30 + 13 + 25 + 31 + 49 + 28 + 38 = 232 PASS"),
  ("totalnya 392–393 PASS", "totalnya 469–470 PASS"),
  ("**Total: 392 assertion PASS** (16+27+17+25+38+49+26 DB · 18+30+13+25+31+49+28 HTTP)",
   "**Total: 469 assertion PASS** (16+27+17+25+38+49+26+39 DB · 18+30+13+25+31+49+28+38 HTTP)"),
  ("*anti-siklus komisi strukturen*, *three-way match pengadaan*, *invariant multi-gudang & opname*, *fairness guard HRIS*, dan *RBAC deny-by-default*.",
   "*anti-siklus komisi strukturen*, *three-way match pengadaan*, *invariant multi-gudang & opname*, *fairness guard HRIS*, *RBAC deny-by-default*, *MFA TOTP RFC 4226/6238 vektor resmi*, *anti-replay kode*, *anti pakai-ulang sandi*, *arsip audit terverifikasi mandiri*, dan *uji skala rantai 5.200 event*."),
  # model/tabel
  ("77 model", "80 model"),
  ("78 tabel", "81 tabel"),
  ("78 tables", "81 tables"),
  ("**MySQL 8.4 InnoDB 78 tabel**", "**MySQL 8.4 InnoDB 81 tabel**"),
  ("**78 tabel InnoDB**", "**81 tabel InnoDB**"),
  # halaman
  ("Peta Halaman (41 Halaman)](#05--peta-halaman--41-halaman-)", "Peta Halaman (42 Halaman)](#05--peta-halaman--42-halaman-)"),
  ("## 📄 05 · Peta Halaman — 41 Halaman", "## 📄 05 · Peta Halaman — 42 Halaman"),
  ("/app<br/>42 halaman · RBAC", "/app<br/>43 halaman · RBAC"),
  ("UI 42 halaman", "UI 43 halaman"),
  ("menampilkan 42 halaman", "menampilkan 43 halaman"),
]
for a, b in ganti:
    r = r.replace(a, b)

# badge fitur DONE count? cek: 48 DONE — tetap (fitur benchmark tidak bertambah)
# baris peta halaman: tambah keamanan setelah langganan
r = r.replace(
  "ubah paket hanya DIREKTOR (ADR-044) |",
  "ubah paket hanya DIREKTOR (ADR-044) |\n| `/app/keamanan` | **Keamanan akun (MFA & P23)** — ganti sandi berkebijakan, MFA TOTP QR provisioning, kode cadangan sekali-pakai, jejak audit kredensial (ADR-047) |")

# peta model per domain: tambah baris Batch 11 setelah baris SaaS Tenant Ops
r = r.replace(
  "| 🏷️ **SaaS Tenant Ops (Batch 10)** | `SubscriptionPlan` · `TenantSubscription` · `RetentionRun` | Langganan berversi (tepat 1 aktif dijaga kode); jejak purge append-only |",
  "| 🏷️ **SaaS Tenant Ops (Batch 10)** | `SubscriptionPlan` · `TenantSubscription` · `RetentionRun` | Langganan berversi (tepat 1 aktif dijaga kode); jejak purge append-only |\n| 🔐 **Keamanan & Arsip (Batch 11)** | `MfaBackupCode` · `PasswordHistory` · `AuditArchive` + field kredensial `User` | Kode cadangan hash-only sekali-pakai; riwayat sandi append-only; arsip audit snapshot berversi |")

# tabel verifikasi: tambah 2 baris batch11 setelah baris batch10-http
baris_db11 = "| `scripts/verify-batch11.mjs` | **Batch 11**: skema 80 model/81 tabel + CHECK, **10 vektor resmi RFC 4226 Appendix D** untuk HOTP, jendela ±1 + anti-replay TOTP, kebijakan sandi P23 7 aturan (mirror), secret terenkripsi AES-256-GCM roundtrip, kode cadangan hash-only sekali-pakai (DB e2e), **uji skala rantai 5.200 event UTUH (verifikasi < 0,1 dtk)** + tamper terdeteksi tepat entryNo + pulih, arsip 2.000 event terverifikasi mandiri + payload-tamper terdeteksi + label unik P2002, seed arsip demo, integrasi RBAC/export/seed | **39/39 PASS** ✅ |\n"
baris_http11 = "| `scripts/verify-batch11-http.mjs` | **Batch 11 HTTP**: login e2e produksi-shaped (sandi salah→generik+audit, benar→sesi httpOnly), ganti sandi e2e (lemah→kebijakan+rincian, lama salah, sah→riwayat, pakai-ulang ditolak), **MFA login: tanpa kode→mfa_perlu tanpa sesi, salah→mfa+audit, valid→sesi+langkah tercatat, REPLAY ditolak, kode cadangan sekali-pakai**, provisioning MFA DIREKTOR via server action nyata (mulai→QR→konfirmasi→8 kode→matikan), arsip audit via action (KEPATUHAN ok, duplikat ditolak, SALES deny) + ekspor CSV RBAC + bundel 69 entitas | **38/38 PASS** ✅ |\n"
r = r.replace(
  "CONCURRENCY anti-oversell: 10 booking paralel pada 3 kursi → tepat 3 sukses, 7 err=oversell, reserved=3** | **28/28 PASS** ✅ |",
  "CONCURRENCY anti-oversell: 10 booking paralel pada 3 kursi → tepat 3 sukses, 7 err=oversell, reserved=3** | **28/28 PASS** ✅ |\n" + baris_db11 + baris_http11)

# roadmap tabel: tambah Batch 11
r = r.replace(
  "· ekspor CSV langganan/retensi + bundel 68 entitas — 392 PASS | ✅ Rilis |",
  "· ekspor CSV langganan/retensi + bundel 68 entitas — 392 PASS | ✅ Rilis |\n| **11** | **KEAMANAN KREDENSIAL & ARSIP AUDIT (ADR-047..048)**: **MFA TOTP RFC 6238 murni Node crypto** (tanpa dependensi baru; secret AES-256-GCM, QR provisioning, anti-replay, kode cadangan sekali-pakai hash-only) untuk DIREKTUR/FINANCE · **kebijakan sandi P23** (≥10 char, besar+kecil+angka, bukan email/nama, anti pakai-ulang 3 riwayat, riwayat append-only) · login produksi-shaped + rate limit + audit 3 faktor · **arsip audit bundel terpisah** (snapshot rentang + sha256 + jangkar, AuditEvent tak tersentuh) · **uji skala rantai 5.200 event utuh < 0,1 dtk** + tamper terdeteksi · ekspor CSV arsip_audit + bundel 69 entitas — **469 PASS** | ✅ Rilis |")

# roadmap mermaid
r = r.replace(
  "Batch 9   : AR/AP Aging : Aset-Penyusutan : 3-Way Match : Multi-Gudang : HRIS : CRM-360 : PESTEL : 392 PASS",
  "Batch 9   : AR/AP Aging : Aset-Penyusutan : 3-Way Match : Multi-Gudang : HRIS : CRM-360 : PESTEL\n    Batch 10  : Langganan-Kuota : Retensi-Teraudit : IDOR-4-Arah : Anti-Oversell : 392 PASS\n    Batch 11  : MFA-TOTP-RFC6238 : Sandi-P23 : Arsip-Audit : Uji-Skala-5200 : 469 PASS")
# peta halaman 23->? : cek juga bundel 68 di bagian lain (F054)
r = r.replace("bundel `mhutu-export-v1`** (manifest + sha256 + 23 entitas)", "bundel `mhutu-export-v1`** (manifest + sha256 + 69 entitas)")
tulis("README.md", r)
print("README.md ✓")

# ============ FEATURE_STATUS.md ============
f = baca("docs/FEATURE_STATUS.md")
f += """
## Ditutup di Batch 11 — Keamanan Kredensial & Arsip Audit (ADR-047..048)

| F | Domain | Fitur | Status | Lokasi | Bukti |
|---|---|---|---|---|---|
| F060 | Security | MFA TOTP untuk DIREKTUR/FINANCE (provisioning QR, anti-replay, kode cadangan sekali-pakai) | DONE & VERIFIED | `/app/keamanan` (ADR-047) | V1–V5 PASS (10 vektor RFC 4226); H11-14..24 (mfa_perlu/salah/valid/replay/cadangan); H11-25..31 (provisioning e2e via server action) |
| F061 | Security | Kebijakan kata sandi P23 + riwayat append-only | DONE & VERIFIED | `/app/keamanan` (ADR-047) | P1–P7 PASS (7 aturan); H11-7..13 (lemah→rincian; sah→riwayat 1 baris; pakai-ulang ditolak) |
| F062 | Governance | Arsip audit bundel terpisah (snapshot rentang + sha256 + jangkar) | DONE & VERIFIED | `/app/audit` + `/api/export?jenis=arsip_audit` (ADR-048) | A5–A7 PASS; H11-32..38 (buat/duplikat/SALES-deny/CSV/bundel 69) |
| F063 | Governance | Uji skala rantai audit 5.200 event + tamper-detection tepat entryNo | DONE & VERIFIED | `scripts/verify-batch11.mjs` (ADR-048) | A1–A4 PASS (verifikasi penuh < 0,1 dtk; restore re-runnable) |

**Bukti agregat Batch 11:** `scripts/verify-batch11.mjs` (DB) **39/39 PASS**, `scripts/verify-batch11-http.mjs` (HTTP/e2e) **38/38 PASS** — total proyek **469 PASS (DB 237 + HTTP 232)**, 80 model + 81 tabel MySQL, bundel 69 entitas.

*Terakhir diperbarui: 20 Desember 2026 — Batch 11 (MFA TOTP RFC 6238, kebijakan sandi P23, arsip audit bundel terpisah, uji skala 5.200 event — 469 PASS total proyek).*
"""
tulis("docs/FEATURE_STATUS.md", f)
print("FEATURE_STATUS.md ✓")
print("SELESAI bagian 1")

# ============ MASTER_BACKLOG.md ============
m = baca("docs/MASTER_BACKLOG.md")
m += """
## Ditutup di Batch 11 (Keamanan Kredensial & Arsip Audit — ADR-047..048, god mode tier max)

- B11-001 MFA TOTP untuk peran berprivileged (ADR-047, P23 lanjutan): implementasi RFC 4226/6238
  murni Node crypto (HMAC-SHA-1, langkah 30 dtk, jendela ±1, 6 digit) — TANPA dependensi baru;
  secret per pengguna terenkripsi AES-256-GCM (kunci OTP_SECRET), provisioning QR otpauth
  server-side; verifikasi server dengan proteksi REPLAY (langkah+kode terakhir tersimpan,
  kode sama ditolak); kode cadangan 8 buah format XXXX-XXXX sekali-pakai (DB hash-only
  sha256(backup|salt|kode), usedAt append-only); matikan-MFA fail-closed (TOTP valid atau kode
  cadangan); audit penuh: MFA_SETUP_STARTED/ENABLED/DISABLED/BACKUP_REGENERATED/LOGIN_GAGAL/
  STATE_RUSAK + LOGIN_MFA_TOTP/LOGIN_MFA_BACKUP. Halaman /app/keamanan (semua peran bisa ganti
  sandi; provisioning MFA hanya DIREKTUR/FINANCE — deny-by-default di UI dan server action).
  Vektor resmi RFC 4226 Appendix D (10/10) membuktikan kripto benar. — DONE & VERIFIED
- B11-002 Kebijakan kata sandi P23 (ADR-047): scrypt + salt per pengguna (tidak pernah plaintext);
  ≥ 10 char, wajib besar+kecil+angka, maks 128, bukan email/nama (case-insensitive), anti
  pakai-ulang (aktif + 3 riwayat terakhir via PasswordHistory append-only); mustChangePassword
  memblokir semua halaman kecuali /app/keamanan (requireUser guard); seed sandi demo scrypt
  (ditampilkan terbuka di /masuk karena data sintetis). — DONE & VERIFIED
- B11-003 Login produksi-shaped (ADR-047): email+sandi (+kode MFA bila aktif) dengan pesan
  gagal generik (tanpa bocor), rate limit 8/5 menit per email (+jendela MFA terpisah), audit
  LOGIN_PASSWORD/LOGIN_MFA_TOTP/LOGIN_MFA_BACKUP/LOGIN_GAGAL; halaman /masuk menampilkan sandi
  demo + form kode MFA dua langkah. — DONE & VERIFIED
- B11-004 Arsip audit bundel terpisah (ADR-048): snapshot berversi rentang rantai ke
  AuditArchive (label unik per tenant, firstEntryNo/lastEntryNo/eventCount/lastHash/payloadSha256);
  AuditEvent TETAP tidak tersentuh (ADR-045); verifikasi mandiri di luar DB hidup
  (payloadArsip + sha256 + jangkar); server action DIREKTUR/KEPATUHAN (FINANCE baca);
  ekspor CSV jenis=arsip_audit (RBAC audit) + bundel mhutu-export-v1 68→69 entitas.
  Uji skala: rantai 5.200 event nyata UTUH, verifikasi rekomputasi penuh < 0,1 detik,
  tamper satu baris terdeteksi tepat pada entryNo-nya + pulih (re-runnable); arsip 2.000
  event terverifikasi; payload diubah 1 char → verifikasi GAGAL. — DONE & VERIFIED
- B11-005 Utang lintas batch: seed rantai audit demo dilengkapi (audit sintetis kini
  ber-hash + arsip seed-2026-12); cleanup suite HTTP TIDAK PERNAH menghapus baris audit
  (append-only — menghapus di tengah rantai merusak hash chain); batch10-http memuat .env
  (pola batch6) agar CRON_SECRET uji = server; verify-batch10 S1/S2 disinkron (≥77 model /
  ≥78 tabel). — DONE
- B11-006 Verifikasi Batch 11: verify-batch11.mjs 39/39 (DB) + verify-batch11-http.mjs
  38/38 (HTTP) — total proyek **469 PASS (DB 237 + HTTP 232)**, 80 model + 81 tabel MySQL,
  bundel 69 entitas; kedua suite re-runnable (email uji unik per run; state demo dipulihkan).
  — DONE

## Sisa Batch 11+ (bukan demo, butuh infrastruktur/pemilik)
- MFA produksi: rate limit terdistribusi per-IP, kunci enkripsi di HSM/KMS, sesi
  signed-token (bukan id) + rotasi; invoice langganan platform + webhook pembayaran nyata
  (menunggu penyedia); porting Laravel (BLOCKED — PHP sandbox); integrasi partner resmi
  (BLOCKED eksternal).
"""
tulis("docs/MASTER_BACKLOG.md", m)
print("MASTER_BACKLOG.md ✓")

# ============ DECISION_LOG.md ============
d = baca("docs/DECISION_LOG.md")
d += """

---

## ADR-047 — MFA TOTP & Kebijakan Kata Sandi (P23) untuk Kredensial Produksi-Shaped (Batch 11)

**Tanggal:** 20 Desember 2026 · **Status:** Diterima & terverifikasi

**Konteks.** Sebelum Batch 11 autentikasi back office adalah mode demo (pilih akun tanpa
sandi). Catatan Batch 4.5 dan halaman masuk menandai "produksi: kredensial + MFA untuk
peran berprivileged" sebagai kebutuhan eksplisit (blueprint §10, P23). Kebutuhan: kekuatan
kripto nyata, TANPA dependensi eksternal (hosting tak tersedia), tanpa menyulitkan
peninjauan demo.

**Keputusan.**
1. **TOTP RFC 4226/6238 murni Node crypto** (`src/lib/mfa.ts`): HMAC-SHA-1, langkah 30 detik,
   6 digit, jendela ±1, base32 RFC 4648 tanpa padding. Vektor resmi RFC 4226 Appendix D
   dipakai sebagai uji kebenaran (10/10).
2. **Secret TOTP terenkripsi at-rest** (AES-256-GCM, kunci turunan OTP_SECRET via scrypt —
   pola kripto.ts ADR-028). Tidak pernah plaintext di DB; QR dibuat server-side (qrcode,
   dependensi lama).
3. **Anti-replay**: langkah + kode yang berhasil disimpan; kombinasi sama ditolak.
4. **Kode cadangan** 8 buah sekali-pakai; DB hash-only `sha256(backup|salt|kode)`;
   regenerasi menonaktifkan seluruh kode lama.
5. **Kebijakan sandi P23**: scrypt + salt per pengguna; ≥10 char + besar + kecil + angka;
   bukan email/nama; anti pakai-ulang aktif + 3 riwayat (PasswordHistory append-only);
   `mustChangePassword` memblokir semua halaman kecuali /app/keamanan.
6. **MFA opt-in** untuk DIREKTUR/FINANCE (peran berprivileged); peran lain tetap sandi-P23.
   Provisioning dilarang di UI *dan* server action untuk peran lain (deny-by-default ganda).
7. **Demo tetap mudah ditinjau**: /masuk menampilkan sandi demo terbuka (data sintetis) dan
   kartu satu-klik mengirim sandi lewat jalur verifikasi nyata.
8. Rate limit 8 percobaan/5 menit per email (+jendela MFA terpisah); pesan gagal generik.

**Alternatif yang ditolak.** (a) Dependensi `otpauth`/`speakeasy` — melanggar batas
"tanpa dependensi hosting"; (b) TOTP disimpan plaintext — risiko dump DB; (c) MFA wajib
otomatis untuk semua akun demo — mempersulit peninjauan; (d) SMS OTP — butuh kredensial
penyedia nyata.

**Konsekuensi.** Login back office kini produksi-shaped dan sepenuhnya teraudit
(3 faktor tercatat). Suite verifikasi membuktikan vektor RFC, anti-replay, sekali-pakai,
dan provisioning e2e via server action nyata (38 uji HTTP). Sesi demo tetap cookie-id
(dokumentasi jujur; upgrade signed-token tercatat di sisa backlog).

---

## ADR-048 — Arsip Audit Bundel Terpisah: Snapshot Berversi, Bukan Penghapusan (Batch 11)

**Tanggal:** 20 Desember 2026 · **Status:** Diterima & terverifikasi

**Konteks.** ADR-045 menetapkan AuditEvent append-only dan purge HANYA untuk data siklus
pendek. Kebutuhan tata kelola lanjutan: auditor/regulator perlu bukti keutuhan rantai
pada satu titik waktu yang bisa dibawa keluar sistem (portabilitas), tanpa melanggar
immunitas audit, dan tanpa merusak rantai hidup.

**Keputusan.**
1. **Arsip = SNAPSHOT, bukan pemindahan**: tabel `AuditArchive` menyimpan rentang
   entryNo (first/last), jumlah event, jangkar hash ujung (lastHash), dan sha256 dari
   payload JSON kanonik seluruh event rentang. AuditEvent tidak pernah disentuh.
2. **Verifikasi mandiri**: `verifikasiArsip()` merekomputasi sha256 + mencocokkan
   rentang + jangkar — arsip bisa diperiksa TANPA database hidup (berkas bundel cukup).
3. **Label unik per tenant** (mis. "Q4-2026"); duplikat ditolak DB (P2002 teruji).
4. **Kewenangan**: membuat arsip = DIREKTUR & KEPATUHAN (pemilik tata kelola jejak);
   FINANCE membaca; SALES/OPERASIONAL ditolak (deny-by-default, teruji).
5. **Uji skala**: rantai 5.200 event dibangun nyata (hash per baris), verifikasi
   rekomputasi penuh < 0,1 detik, tamper satu baris terdeteksi tepat pada entryNo-nya,
   pulih setelah restore (re-runnable) — bukti O(n) praktis untuk produksi.
6. **Portabilitas**: arsip ikut bundel `mhutu-export-v1` (68→69 entitas) + CSV
   `jenis=arsip_audit` (RBAC audit).
7. **Disiplin suite**: cleanup verifikasi HTTP TIDAK PERNAH menghapus baris audit —
   menghapus di tengah rantai merusak hash chain (ditemukan & diperbaiki saat Batch 11).

**Alternatif yang ditolak.** (a) Menghapus event lama setelah diarsipkan — melanggar
ADR-045; (b) ekspor berkas tanpa baris DB — tidak bisa diaudit/di-hitung ulang dari
aplikasi; (c) menyimpan payload di DB — menggandakan data besar tanpa kebutuhan.

**Konsekuensi.** Bukti integritas kini portabel dan dapat diverifikasi ulang kapan pun;
halaman audit menampilkan status UTUH/PUTUS per arsip; sisa: alamat kustodi eksternal
(WORM storage) saat produksi.
"""
tulis("docs/DECISION_LOG.md", d)
print("DECISION_LOG.md ✓")

# ============ AI_PROJECT_STATE.md ============
a = baca("docs/AI_PROJECT_STATE.md")
a += """

---

# Checkpoint Batch 11 — Keamanan Kredensial & Arsip Audit (ADR-047..048)

Tanggal: 20 Desember 2026 · Status: IMPLEMENTED & TESTED (demo) · Bukti: **469 PASS (DB 237 + HTTP 232)**, 80 model Prisma + 81 tabel MySQL, bundel 69 entitas, re-runnable (email uji unik per run; kedua rantai exit 0).

## Yang selesai di Batch 11

| Area | Status | Bukti |
|---|---|---|
| MFA TOTP RFC 4226/6238 murni Node crypto (ADR-047) | DONE & VERIFIED | 10/10 vektor RFC 4226 Appendix D (V1); jendela ±1, format/replay ditolak (V3–V4); tanpa dependensi baru |
| Secret terenkripsi + provisioning QR | DONE & VERIFIED | AES-256-GCM roundtrip dengan kunci env (M1); QR svg + secret di /app/keamanan (H11-27) |
| Anti-replay + kode cadangan sekali-pakai | DONE & VERIFIED | M3 replay ditolak; M4–M7 hash-only + sekali-pakai; H11-21..24 (cadangan diterima→usedAt→dipakai lagi ditolak) |
| Kebijakan sandi P23 (ADR-047) | DONE & VERIFIED | P1–P7 (7 aturan deterministik); H11-7..13 (lemah→rincian; sah→riwayat; pakai-ulang ditolak); riwayat append-only |
| Login produksi-shaped + audit 3 faktor | DONE & VERIFIED | H11-2..5 (sandi salah generik + LOGIN_GAGAL; benar→sesi httpOnly + LOGIN_PASSWORD); H11-14..20 (MFA wajib; valid→LOGIN_MFA_TOTP; replay ditolak) |
| Provisioning MFA via server action nyata | DONE & VERIFIED | H11-25..31 (mulai→QR→konfirmasi→8 kode→matikan; rantai audit SETUP→ENABLED→DISABLED) |
| Arsip audit bundel terpisah (ADR-048) | DONE & VERIFIED | A5–A7 (verifikasi mandiri; payload tamper terdeteksi; label unik P2002); H11-32..38 (KEPATUHAN buat; duplikat ditolak; SALES deny; CSV RBAC; bundel 69) |
| Uji skala rantai 5.200 event | DONE & VERIFIED | A1–A4 (UTUH; verifikasi 84 ms; tamper tepat entryNo 2601; pulih re-runnable) |
| Seed rantai + arsip demo | DONE | Audit seed kini ber-hash (18 event rantai 1–18) + arsip seed-2026-12 (E1) |

## Keputusan penting Batch 11

- Kripto TOTP ditulis sendiri (murni Node crypto) TAPI dibuktikan dengan vektor resmi RFC —
  bukan "kripto buatan sendiri yang dipercaya begitu saja".
- Baris audit TIDAK PERNAH dihapus oleh cleanup suite (append-only mutlak) — ditemukan saat
  uji: menghapus baris tengah rantai memutus hash chain tenant.
- `mustChangePassword` memblokir seluruh halaman kecuali /app/keamanan (guard di requireUser).
- Demo tetap mudah: /masuk menampilkan sandi demo terbuka; kartu satu-klik memakai jalur
  verifikasi nyata (bukan pintas).
- Sesi demo masih cookie-id — upgrade signed-token/rotasi dicatat di sisa backlog (jujur,
  tidak diklaim).

## Status task selanjutnya (Batch 12 rekomendasi)

1. Sesi signed-token + rotasi + daftar perangkat aktif (hardening sesi).
2. i18n penuh EN/AR-RTL di UI belakang (struktur i18n sudah ada).
3. Halaman publik kepatuhan strukturen (dari Batch 8 sisa) + dashboard keamanan agregat.
4. Porting Laravel 13 + MySQL 8.4 (BLOCKED — PHP sandbox) dari baseline 81 tabel.
"""
tulis("docs/AI_PROJECT_STATE.md", a)
print("AI_PROJECT_STATE.md ✓")
print("SELESAI bagian 2")
