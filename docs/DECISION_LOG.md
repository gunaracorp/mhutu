# MHUTU — DECISION LOG

Format: ADR ringkas. Status: ACCEPTED / PROPOSED / UNVERIFIED.

## ADR-001 — Stack prototype: Next.js di sandbox, produksi tetap Laravel

- Status: ACCEPTED
- Tanggal: 18 Desember 2026
- Konteks: Master Build Protocol menetapkan Laravel 13 + MySQL untuk shared hosting.
  Lingkungan eksekusi Batch 1 tidak menyediakan PHP; kelayakan Laravel tidak dapat
  diuji di sini. Pengguna meminta aplikasi yang bisa langsung dilihat dan diuji.
- Keputusan: membangun prototype interaktif dengan Next.js 16 + Prisma + SQLite untuk
  membuktikan alur kerja dan desain UI; jalur produksi shared hosting tetap Laravel/MySQL
  sesuai Developer Pack. Prototype diposisikan sebagai spesifikasi hidup, bukan artefak produksi.
- Alternatif yang ditolak: (a) menulis kode Laravel tanpa bisa menjalankannya — berisiko
  mengklaim "selesai" tanpa bukti eksekusi; (b) menunda build sampai hosting tersedia —
  bertentangan dengan permintaan pengguna.
- Dampak: migrasi ke Laravel perlu dipetakan (Blade views, controller/service, migrations).
- Batas: JANGAN menjalankan prototype ini di produksi dengan data nyata.

## ADR-002 — Satuan uang demo: integer rupiah

- Status: ACCEPTED (dengan catatan)
- Konteks: SQL baseline menggunakan BIGINT minor-unit (exponent 2). Prisma `Int` di SQLite
  berisiko overflow untuk nilai minor-unit besar (contoh: Rp275 jt × 100 melebihi 2^31-1).
- Keputusan: demo menyimpan integer rupiah penuh. Produksi wajib kembali ke minor-unit
  ISO 4217 (BIGINT) seperti SQL baseline, atau BigInt di ORM.
- Dampak: format tampilan tidak memakai desimal; logika alokasi tetap integer dan aman.

## ADR-003 — Readiness gate mengikuti model hard blocker

- Status: ACCEPTED
- Konteks: Blueprint Section 5.2 melarang keputusan release berbasis persentase rata-rata.
- Keputusan: keputusan gate = f(hard blocker, blocked, at_risk/unknown) — bukan rata-rata.
  Release hanya oleh peran Direktur/Operasional; ditolak oleh server bila gate gagal.
- Dampak: fungsi `readinessDecision()` menjadi satu sumber kebenaran status gate.

## ADR-004 — Konfirmasi booking menuntut lunas + terekonsiliasi

- Status: ACCEPTED
- Konteks: acceptance criteria Developer Pack: receipt belum rekonsiliasi ≠ pembayaran final.
- Keputusan: server menolak konfirmasi bila invoice belum `paid` atau masih ada receipt
  berstatus bukan `reconciled`/`reversed`. Pembatalan booking yang punya bukti pembayaran
  aktif ditolak (alur refund/reversal dana = Fase 2).

## ADR-005 — Penomoran dokumen berbasis suffix maksimum + UNIQUE constraint

- Status: ACCEPTED
- Konteks: bug ditemukan saat E2E — nomor INV duplikat karena count-based generation
  pada nomor non-kontinu (seed melompati INV-2026-0003).
- Keputusan: nomor berikutnya = (suffix maksimum yang ada) + 1; ditambah constraint
  UNIQUE(tenant, number/code) pada Invoice, Receipt, Booking — selaras baseline SQL
  (uq_invoice_number, uq_receipt_number, uq_booking_number).

## ADR-006 — Paspor hanya tampil ter-mask di demo

- Status: ACCEPTED
- Konteks: acceptance criteria: paspor tersimpan terenkripsi; tampilan masked kecuali
  permission khusus.
- Keputusan: demo hanya menyimpan `passportMasked`. Produksi: ciphertext field-level +
  HMAC fingerprint untuk pencarian (baseline SQL sudah menyediakan dua kolom tersebut).

## ADR-007 — Jurnal double-entry: posting otomatis, pembalik, wajib berimbang

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 2)
- Konteks: acceptance criteria Developer Pack (M3) menuntut ledger double-entry yang
  terintegrasi dengan alur keuangan; jurnal tidak boleh bisa "tidak berimbang" maupun
  diubah setelah posting.
- Keputusan:
  (a) Penerbitan invoice → posting `DR Piutang Jamaah / CR Pendapatan Paket`;
  (b) Rekonsiliasi receipt → posting `DR Kas & Bank / CR Piutang Jamaah` (atau CR Pendapatan
  bila receipt tanpa invoice); (c) reversal receipt / void invoice → memposting **entry
  pembalik** (baris di-swap) tanpa menyentuh entry asli (immutable);
  (d) jurnal manual ditolak server bila total debit ≠ total kredit;
  (e) seluruh posting berada dalam transaksi DB yang sama dengan mutasi domain + audit.
- Dampak: saldo piutang ledger berbasis rekonsiliasi — bisa berbeda dengan antrean alokasi
  berstatus pending/eksepsi; perbedaan ini disajikan eksplisit di halaman Laporan.
- Produksi: MySQL dengan posting immutable + hash chain per entry.

## ADR-008 — Brankas dokumen: penyimpanan privat + signed URL + scan stub

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 2)
- Konteks: dokumen jamaah (paspor/visa) adalah data sensitif; tidak boleh terekspos sebagai
  berkas statis publik.
- Keputusan: berkas disimpan di luar folder publik (`vault-demo/<tenant>/<uuid>.ext`),
  diperiksa dengan magic bytes (bukan nama/ekstensi), hash sha256 tercatat per berkas,
  unduhan hanya lewat tautan bertanda tangan HMAC-SHA256 + kedaluwarsa 5 menit yang juga
  menuntut sesi sah, dan scan stub (deteksi pola EICAR) dapat memblokir unggahan;
  peran Kepatuhan/Operasional/Direktur dapat memblokir/memulihkan berkas.
- Batas demo: antivirus sungguhan, object storage + KMS, dan audit akses per unduhan
  tetap menjadi kewajiban produksi (Batch 3+). Rahasia signing demo via VAULT_SECRET
  (lihat .env.example) — wajib diganti di lingkungan nyata.

## ADR-009 — Engine komisi agen: akrual saat rekonsiliasi, payout double-entry

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 3)
- Konteks: backlog P10 (komisi engine NOT_STARTED) dan utang teknis Batch 2 #4
  (laporan komisi). Komisi tidak boleh lahir dari pembayaran yang belum terverifikasi.
- Keputusan:
  (a) akrual dibuat ATOMIK saat receipt di-rekonsiliasi — basis = total alokasi aktif;
  (b) dua mode komisi mengikuti kolom Agent: `rate_bps` (persentase basis) dan `fixed`
      (nominal tetap × jamaah berstatus "ikut");
  (c) jurnal akrual: `DR Beban Komisi Agen (5-5200) / CR Utang Komisi Agen (2-2200)`;
  (d) payout: `DR Utang Komisi Agen / CR Kas & Bank` + referensi transfer + nomor jurnal;
  (e) reversal/refund receipt otomatis MEMBATALKAN komisi terkait beserta entry pembalik
      (paid → balik payout; accrued → balik akrual) — jurnal asli tidak pernah diubah;
  (f) snapshot `rateBps` disimpan per komisi agar perubahan konfigurasi agen tidak
      mengubah komisi historis.
- Dampak: neraca saldo tetap berimbang pada semua jalur (terverifikasi runtime: akrual,
  payout, pembatalan, reversal receipt ber-komisi paid).
- Ekspor: `GET /api/export?jenis=komisi` (RBAC: komisi atau laporan).

## ADR-010 — Refund dana penuh: dua fase (ajukan → proses), jurnal pembalik kas

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 3)
- Konteks: reversal lama hanya "menarik alokasi" tanpa mencatat pengembalian dana.
  Backlog P14 meminta refund dana penuh sebagai workflow terpisah.
- Keputusan:
  (a) refund diajukan ATAS receipt berstatus `reconciled` (dua fase: pending → processed);
  (b) satu receipt hanya boleh memiliki satu refund aktif;
  (c) memproses refund = atomik: tarik alokasi → receipt `reversed` → hitung ulang invoice
      → posting `REFUND` (DR Piutang Jamaah bila ada invoice, atau DR Pendapatan bila
      tanpa invoice / CR Kas & Bank) → batalkan komisi terkait (ADR-009) → notifikasi
      DIREKTUR;
  (d) pengembalian dana fisik terjadi di rekening eksternal tenant — sistem mencatat
      bukti & jurnal (bukan penampungan dana);
  (e) booking tidak diubah otomatis — pembatalan booking tetap lewat alur tersendiri
      yang kini lolos guard karena receipt sudah reversed.
- Dampak: kasus uji runtime — refund Rp28,5 jt atas RCP-2026-0006 membalik kas dengan
  benar dan neraca tetap berimbang.

## UNVERIFIED — menunggu data pengguna

- Preflight shared hosting (versi PHP, ekstensi, cron, document root) → checklist Section 8.2
  Master Prompt belum bisa diisi. Status: UNVERIFIED sampai pengguna memberikan data panel.
- Status legal/IP MUHDIN–MHUTU & PT MHUTU Global Sistem → tetap terbuka (Gate G0 blueprint).
- Keputusan pilot pertama (PPIU/PIHK/KBIHU) → menunggu pemilik produk.
