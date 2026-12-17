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


## ADR-011 — Refund parsial multi-cicilan + persetujuan dua level

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4)
- Konteks: ADR-010 hanya mengatur refund PENUH satu langkah (ajukan → proses) dan
  melarang lebih dari satu refund aktif per receipt. Kebutuhan riil: refund cicilan
  (parsial berulang) dan kontrol ganda sebelum dana keluar.
- Keputusan:
  (a) Refund memakai `kind` = `full | partial`, dengan `installmentNo/installmentTotal`
      untuk pencicilan; refund parsial berulang diperbolehkan — yang dijaga adalah
      SATU refund DALAM PIPELINE per receipt (pending/approved_l1/approved_l2);
  (b) sisa refundable = nominal receipt − jumlah refund parsial berstatus `processed`;
      refund penuh hanya boleh bila sisa refundable = nominal receipt penuh;
  (c) pipeline persetujuan: `pending → approved_l1 (DIREKTUR) → approved_l2 (FINANCE)
      → processed (FINANCE)`; pembatalan hanya dari pending/approved_l1; setiap tahap
      menulis audit + outbox + notifikasi peran tujuan;
  (d) proses refund parsial: alokasi receipt DIKURANGI sebesar nominal refund
      (anti negatif), receipt TETAP `reconciled`, invoice dihitung ulang, jurnal
      `REFUND` (DR Piutang|Pendapatan / CR Kas) hanya sebesar nominal refund, dan
      KOMISI TIDAK DIBATALKAN (basis akrual tetap — komisi lahir dari dana yang
      terekonsiliasi, refund parsial tidak menarik seluruh basis);
  (e) proses refund penuh mengikuti ADR-010 (tarik seluruh alokasi, receipt reversed,
      komisi dibatalkan + entry pembalik).
- Dampak: neraca saldo tetap berimbang pada kedua jalur (terverifikasi runtime:
  parsial Rp20 jt atas RCP-2026-0004 dan penuh atas RCP-2026-0006; TOTAL D−K = 0).

## ADR-012 — Komisi bertingkat, target penjualan, potongan PPh 23 & slip komisi

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4)
- Konteks: backlog komisi bertingkat & target (utang teknis Batch 3 #2). Perlu
  insentif bertingkat tanpa mengubah komisi historis dan kewajiban pajak atas
  komisi jasa agen (PPh 23).
- Keputusan:
  (a) mode komisi agen diperluas `tiered`: rate diambil dari tabel `CommissionTier`
      (agentId NULL = tingkat bawaan tenant; agentId terisi = override agen);
      agen memakai tingkat TERTINGGI yang tercapai oleh kumulatif penjualan
      terekonsiliasi tahun berjalan (basis komisi aktif + basis berjalan);
  (b) snapshot per komisi: `rateBps` + `tierName` — perubahan tingkat tidak
      mengubah komisi historis (selaras ADR-009 f);
  (c) `Agent.annualTargetAmount` menampilkan progres target tahunan (informasi,
      tidak memengaruhi perhitungan);
  (d) payout komisi memotong PPh 23 (Agent.taxBps, default 200 bps = 2% atas
      bruto): jurnal `DR 2-2200 (bruto) / CR 1-1000 (netto) / CR 2-2300 Utang
      Pajak PPh 23`; akun 2-2300 ditambahkan ke chart of accounts; bila taxBps
      = 0 jurnal kembali dua arah;
  (e) slip komisi (halaman cetak internal ber-RBAC komisi) memuat bruto, potongan,
      netto, referensi jurnal/payout, dan blok tanda tangan; laporan pajak
      (`/app/pajak`) merekap bukti potong per payout + ekspor CSV `jenis=pajak`;
      SPT Masa resmi tetap tanggung jawab tenant (demo bukan format SPT).
- Dampak: uji runtime — akrual tiered Gold 2,5% (KMS-2026-0003 Rp1 jt), payout
  Rp2 jt → potongan Rp40.000 masuk 2-2300; neraca tetap berimbang.

## ADR-013 — Portal Jamaah (P18): sesi ringan berbasis kode booking (demo)

- Status: ACCEPTED (demo; autentikasi produksi = Batch 5)
- Tanggal: 18 Desember 2026 (Batch 4)
- Konteks: backlog P18 (portal jamaah & keluarga) masih NOT_STARTED; jamaah perlu
  melihat status tanpa akses back office.
- Keputusan:
  (a) portal publik `/portal` terpisah dari `/app` (layout terang, RBAC internal
      tidak berlaku di sini); login demo = kode booking + 4 digit akhir nomor HP
      salah satu jamaah pada booking (cookie HttpOnly, sameSite lax, path /portal,
      usia 8 jam);
  (b) data yang terlihat: status booking, progres pembayaran (hanya receipt
      terverifikasi/reversed diperhitungkan — alokasi aktif vs total invoice),
      checklist dokumen per jamaah, info keberangkatan + countdown, tahapan
      program standar; TIDAK menampilkan angka internal lain (komisi, HPP, dsb.);
  (c) login portal dicatat sebagai audit event PORTAL_LOGIN per tenant;
  (d) PRODUKSI (Batch 5): OTP WhatsApp/SMS + rate limit + penyimpanan hash,
      dan semua guard kebijakan PDP ditinjau ulang — mekanisme 4-digit HP HANYA
      untuk demonstrasi.
- Dampak: dua akun demo teruji (BKG-2026-001/1127, BKG-2026-010/6001).

## ADR-014 — Engine Pemasok: kurs lock saat pesanan + SLA hanya dari bukti terdokumentasi

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4.5)
- Konteks: blueprint §5.4 menuntut SLA score hanya dari deliveries/disputes terdokumentasi
  dan sample size; kurs vendor yang berubah-ubah membuat biaya keberangkatan tidak stabil.
- Keputusan:
  (a) pesanan layanan (PO) pemasok menyimpan `rateToIdr` saat dibuat (kurs lock) — nilai
      IDR komitmen = amount × kurs lock, tidak ikut fluktuasi kurs harian (revaluasi
      formal tetap tanggung jawab akuntansi produksi);
  (b) state machine pesanan: dipesan → dikonfirmasi → terpenuhi/bermasalah/dibatalkan;
      status `terpenuhi` WAJIB menyertakan bukti (evidenceNote) — ditolak server bila kosong;
  (c) skor SLA = terpenuhi / (terpenuhi + bermasalah), hanya bila sampel ≥ 3; sampel di
      bawah ambang menampilkan "skor ditahan" — bukan angka dari 1-2 kejadian;
  (d) simulasi keterlambatan bersifat read-only (query param), tidak mengubah data.
- Dampak: terverifikasi UJI-6a/6b/6c (skor null bila sampel < 3; 3+1 = 75%).

## ADR-015 — Evidence & Case Management: state machine kasus + penutupan wajib resolusi

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4.5)
- Konteks: blueprint §5.5 — setiap insiden/komplain/koreksi punya bukti, pelaku, waktu,
  alasan, status; tidak ada penyelesaian tanpa jejak.
- Keputusan:
  (a) kasus = CaseFile + CaseUpdate (append-only); setiap perubahan status menulis
      CaseUpdate baru + AuditEvent (tidak ada edit historis);
  (b) transisi hanya lewat `CASE_TRANSITIONS` (terbuka → ditangani/eskalasi → selesai →
      ditutup); transisi di luar peta ditolak server;
  (c) penutupan (ditutup) wajib menyertakan resolusi — divalidasi server;
  (d) prioritas kasus (rendah…kritis) mengurutkan daftar; kasus kritis/tinggi masuk
      notifikasi peran pada iterasi notifikasi.
- Dampak: uji RBAC — KEPATUHAN & OPERASIONAL & DIREKTUR/FINANCE boleh kasus; SALES tidak.

## ADR-016 — Audit trail tamper-evident: hash chain per tenant

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4.5)
- Konteks: blueprint §10 — append-only audit; bukti harus dapat menunjukkan bahwa ia
  tidak pernah diubah. Append-only di level aplikasi belum cukup bila DB bisa diubah.
- Keputusan:
  (a) setiap AuditEvent baru dirantai: `hash = sha256("mhutu-audit-v1" | tenantId |
      entryNo | prevHash | aktor | aksi | subjek | summary | correlationId | waktu | meta)`;
      `prevHash` = hash baris terakhir tenant (atau "GENESIS" untuk event pertama);
  (b) baris legacy (pra-Batch 4.5) TIDAK pernah dimigrasi paksa — tidak punya hash dan
      dihitung sebagai "legacy" saat verifikasi (jujur terhadap sejarah data demo);
  (c) verifikasi rantai dihitung ulang penuh di halaman Audit (badge RANTAI UTUH/PUTUS)
      dan di script verifikasi; tamper pada satu karakter summary manapun memutus rantai
      pada entryNo yang bersangkutan (terverifikasi UJI-2b);
  (d) produksi MySQL: DB user aplikasi hanya INSERT/SELECT pada audit_events; verifikasi
      berkala dijadwalkan dan hasilnya ikut dirantai.
- Dampak: algoritma mirror di scripts/verify-batch45.mjs harus identik dengan lib/audit.ts —
  kegagalan identitas = kegagalan verifikasi (dideteksi otomatis oleh UJI-2a).

## ADR-017 — Policy & Compliance Engine: aturan bersumber, berversi, tidak di-hardcode

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4.5)
- Konteks: blueprint §5.1 — aturan regulasi wajib punya yurisdiksi, penerbit, sumber,
  tanggal efektif, jadwal review, pemilik; modul lain merujuk versi, bukan teks di kode.
- Keputusan:
  (a) PolicyItem menyimpan semua atribut di atas + peta dampak (impactSummary);
  (b) status efektif DIHITUNG dari tanggal (berlaku/akan_berlaku/kedaluwarsa/perlu_review/
      dicabut) — deterministik, diuji dengan 5 kasus tanggal sintetis (UJI-5);
  (c) entri demo = CONTOH SINTETIS berlabel "(contoh demo)" dengan sumber example.com —
      bukan rujukan regulasi sungguhan; produksi diisi tim kepatuhan terhadap sumber resmi;
  (d) kategori kebijakan dipetakan ke artefak dampak (DAMPAK_KATEGORI) sebagai dasar
      impact assessment perubahan aturan pada fase berikutnya.
- Dampak: registry izin (License) tetap ada — License = milik tenant; PolicyItem = aturan
  yang berlaku umum. Keduanya saling melengkapi, tidak tumpang tindih.

## ADR-018 — Tanya Data: copilot deterministik read-only + abstention (tanpa LLM di demo)

- Status: ACCEPTED
- Tanggal: 18 Desember 2026 (Batch 4.5)
- Konteks: blueprint §J/F047 — Q&A analitik role-scoped dengan sitasi & abstention;
  demo sandbox tidak punya API LLM dan tidak boleh mengirim data keluar tanpa gateway.
- Keputusan:
  (a) Batch 4.5 memakai interpreter intent berbasis aturan (regex Bahasa Indonesia) atas
      daftar metrik yang diwhitelist — jawaban selalu dapat direproduksi dan disitasi;
  (b) metrik uang menolak peran tanpa akses (canSeeMoney) — penolakan dicatat ke audit;
  (c) pertanyaan di luar daftar intent dijawab ABSTAIN ("tidak yakin, tidak menebak");
  (d) tidak ada mutasi, tidak ada LLM eksternal, tidak ada PII yang ditampilkan;
  (e) Phase 23: di belakang AI gateway (redaksi PII, allowlist alat, prompt-injection
      defense, human approval untuk aksi) — arsitektur ini sudah menyediakan jalur itu.
- Dampak: H-11 terverifikasi (SALES halaman tanya 200); penolakan metrik uang di dalam
  action berstatus IMPLEMENTED (logika server) — pengujian aksi ber-status e2e menyusul.

## UNVERIFIED — menunggu data pengguna

- Preflight shared hosting (versi PHP, ekstensi, cron, document root) → checklist Section 8.2
  Master Prompt belum bisa diisi. Status: UNVERIFIED sampai pengguna memberikan data panel.
- Status legal/IP MUHDIN–MHUTU & PT MHUTU Global Sistem → tetap terbuka (Gate G0 blueprint).
- Keputusan pilot pertama (PPIU/PIHK/KBIHU) → menunggu pemilik produk.
