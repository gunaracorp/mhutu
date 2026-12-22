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

## ADR-019 — Konfigurasi tenant berversi + onboarding baku (F003, F051)
- Tanggal: 18 Desember 2026 (Batch 5)
- Konteks: benchmark F003 (konfigurasi per tenant) dan F051 (onboarding) belum ter-install;
  konfigurasi lama berupa nilai tunggal tanpa riwayat.
- Keputusan: ConfigItem berversi (key, version, effectiveFrom) — koreksi SELALU versi baru,
  baris lama tidak pernah diubah (pola sama dengan PolicyItem ADR-017). Resolusi nilai
  efektif = versi dengan effectiveFrom terbaru yang sudah lewat. OnboardingTask = 6 langkah
  aktivasi baku per tenant dengan penuntasan teraudit.
- Dampak: B-3a..c PASS (resolusi sekarang vs masa depan, baris lama utuh); katalog kunci
  bawaan (kurs, cutoff, jendela anomali, pengingat izin) terdokumentasi di lib/config.ts.

## ADR-020 — Keuangan Batch 5: revaluasi kurs, anomali, fee kanal (F011, F012, F014)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan:
  (a) Revaluasi = eksposur PO valas terbuka (dipesan/dikonfirmasi) × selisih kurs lock
      rata-rata tertimbang vs FxRate terbaru; posting jurnal berimbang: rugi →
      DR 5-5300 / CR 2-2400; laba → DR 1-4500 / CR 4-4200 (akun baru di AKUN).
  (b) Anomali deterministik dua aturan: A1 pembayaran ganda per booking dalam jendela
      config (default 7 hari), A2 providerRef dipakai ≥2 receipt non-reversed; bendera
      bukan vonis — tinjau/abaikan hanya manusia dan teraudit.
  (c) FeeSchedule per kanal (feeBps + fixedFee); net = bruto − fee — dipakai sebelum
      pencocokan setoran bersih.
- Dampak: B-9..B-11 PASS; ledger tetap seimbang (B-1); tanpa false positive pada seed.

## ADR-021 — Inventaris: kartu stok append-only + readiness kit (F015, F016)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: StockMovement APPEND-ONLY (koreksi = movement penyesuaian); qtyOnHand
  denormalisasi yang selalu == Σ movement (diverifikasi B-4); saldo negatif DITOLAK.
  KitRequirement per keberangkatan (qtyPerPilgrim); kebutuhan = qtyPerPilgrim × jamaah
  terkonfirmasi — tanpa perkiraan manual. Multi-gudang & costing jurnal = Fase 16.
- Dampak: B-4, B-5a/b PASS; kekurangan kit ≤30 hari keberangkatan ditandai ring merah.

## ADR-022 — Skor EXPLAINABLE: lead, dekomposisi varians, kesehatan (F018, F034, F035)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: SEMUA skor menampilkan faktor & bobot terbuka — berkebalikan dengan praktik
  skor tertutup. (a) Skor lead v1: sumber (30) + kontak (20) + pipeline (25) +
  follow-up (15) + booking (10); (b) dekomposisi varians: ΔR = ΔV·P0 + V1·ΔP —
  identitas eksak TANPA sisa interaksi; (c) kesehatan komposit 5 komponen
  (keuangan 30, operasional 25, kepatuhan 20, pemasok 15, pertumbuhan 10) dengan
  catatan per faktor; SLA pemasok tanpa sampel cukup = netral (8), bukan opini.
- Dampak: B-13 PASS; skor tampil di halaman Leads & Analitik dengan faktor terlihat.

## ADR-023 — Broadcast patuh-consent (F019, F045)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: audiens dihitung deterministik SAAT KIRIM: consent pemasaran disetujui ∩
  kontak ada ∩ tidak suppressed; yang tertahan DIHITUNG dan dicatat (suppressedCount),
  tidak pernah dikirim diam-diam. Kanal in-app aktif; wa/email_stub hanya menyimpan
  intent tanpa mengirim (adapter provider resmi = Fase 20). Seed menggunakan hitungan
  konsen yang sama (bukan angka klaim).
- Dampak: B-12 PASS (recipientCount seed == hasil perhitungan konsen).

## ADR-024 — Manifest berversi + bagasi chain-of-custody (F025, F026, F028)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: (a) ManifestVersion = SNAPSHOT baris + konflik + checksum sha256 kanonik;
  versi lama status superseded, tidak pernah diedit; konflik C1 (paspor kosong),
  C2 (dokumen belum lengkap), C3 (paspor kedaluwarsa sebelum pulang) — deteksi
  deterministik saat generate. (b) BagTag QR (payload mhutu-bag-v1) + BagScan
  append-only dengan rantai wajib dicetak→scan masuk→muat→serah; hilang dicatat
  sebagai status, bukan penghapusan. (c) Ekspor regulator = format umum MHUTU dengan
  peta kolom terdokumentasi; nomor paspor SELALU versi ter-mask di layar & ekspor;
  adapter format resmi pemerintah tetap BLOCKED sampai diotorisasi.
- Dampak: B-6a..c, B-7 PASS; H2-5a..c PASS; ekspor manifest dibatasi DIREKTUR/OPERASIONAL.

## ADR-025 — Portal: agen + upload dokumen jamaah (F031, F042)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: (a) Portal agen: login kode agen + 4 digit HP (demo; produksi OTP — ADR-013),
  data hanya milik agen itu (agentId filter), komisi/target server-authoritative;
  deposit/reward ledger belum dijanjikan (Fase 17/18). (b) Upload jamaah via portal masuk
  brankas privat (magic bytes + EICAR + sha256 + audit PORTAL_UPLOAD) — bukti bayar &
  dokumen tanpa kirim via WA pribadi; verifikasi staf naikkan checklist.
- Dampak: H2-6a..d PASS; alur vault yang sudah terverifikasi Batch 2 dipakai ulang.

## ADR-026 — SOP/QMS berversi di dalam sistem (F046)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: SopDocument per tenant (kode+judul+versi): draft → efektif → dicabut;
  efektif baru otomatis MENCABUT versi efektif lama (supersededBy tercatat); tepat satu
  efektif per kode dijaga & diverifikasi (B-14). Berbeda dari 12 dokumen dasar proyek
  (docs/project) yang bersifat repo-level.
- Dampak: SOP proses kunci tenant hidup di sistem yang sama dengan audit trail-nya.

## ADR-027 — Usulan tindakan human-in-the-loop (F048)
- Tanggal: 18 Desember 2026 (Batch 5)
- Keputusan: mesin aturan DETERMINISTIK (tanpa LLM) menghasilkan ActionDraft dengan
  rationale terhitung; pipeline diusulkan → disetujui (khusus DIREKTUR) → dieksekusi
  (khusus DIREKTUR, payload deterministik: buat notifikasi pengingat/tugas kepatuhan/
  catatan pembelian); ditolak berhenti teraudit. Pembuat usulan ≠ penyetuju.
- Dampak: B-15 PASS (bahan aturan nyata di seed); LLM gateway tetap Phase 23 (ADR-018e).

## UNVERIFIED — menunggu data pengguna

- Preflight shared hosting (versi PHP, ekstensi, cron, document root) → checklist Section 8.2
  Master Prompt belum bisa diisi. Status: UNVERIFIED sampai pengguna memberikan data panel.
- Status legal/IP MUHDIN–MHUTU & PT MHUTU Global Sistem → tetap terbuka (Gate G0 blueprint).
- Keputusan pilot pertama (PPIU/PIHK/KBIHU) → menunggu pemilik produk.

## ADR-028 — OTP produksi portal jamaah & agen (dua langkah)
- Tanggal: 18 Desember 2026 (Batch 6)
- Keputusan: login portal ganti dari "kode + 4 digit HP langsung menjadi sesi" menjadi
  dua langkah: (1) validasi identitas (kode booking/agen + 4 digit akhir HP) hanya untuk
  MENERBITKAN OTP 6 digit; (2) verifikasi OTP membuka sesi. OTP tidak pernah disimpan
  polos: sha256(salt|kode) untuk verifikasi (timing-safe), AES-256-GCM (kunci scrypt
  dari OTP_SECRET) hanya untuk pengiriman adapter & kotak demo. TTL 5 menit, single-use,
  maks 3 percobaan (lalu TERKUNCI walau kode benar), rate limit 3 permintaan/10 menit per
  subjek. Tanpa adapter terkonfigurasi, OTP ditampilkan di layar berlabel "Kode demo"
  (channel demo_screen) — produksi wajib adapter WA/SMS/email (ADR-030).
- Dampak: B6-1..B6-9 PASS; outbox PORTAL_OTP_ISSUED tidak pernah memuat kode polos (B6-10);
  H6-1..H6-5 PASS (kotak demo hanya saat AKTIF + ref cocok).

## ADR-029 — PWA offline penuh (service worker + halaman luring)
- Tanggal: 18 Desember 2026 (Batch 6)
- Keputusan: service worker `public/sw.js` (versi per-build, aktivasi membersihkan cache
  lama): navigasi network-first dengan fallback `/offline.html` (halaman mandiri, tema
  navy/gold, tanpa dependensi); aset statis (`/_next/static`, `/icons`) cache-first;
  POST/form action dan `/api/*` tidak pernah di-cache. Registrasi via `SwRegister`
  di root layout, gagal registrasi tidak mengganggu UI.
- Dampak: H6-6/H6-7 PASS; B6-15 PASS (konten SW & offline page).

## ADR-030 — Adapter notifikasi email/WA + pengurasan outbox via cron
- Tanggal: 18 Desember 2026 (Batch 6)
- Keputusan: outbox tetap sumber kebenaran; adapter hanya pengirim. JENIS adapter
  (none/smtp/http untuk email; none/http untuk WA) dikonfigurasi per tenant via
  ConfigItem berversi; KREDENSIAL hanya di environment (SMTP_URL, WA_GATEWAY_URL/TOKEN,
  CRON_SECRET) — tidak pernah di DB. Tanpa adapter = mode dry-run: baris outbox ditandai
  `delivered` dengan catatan eksplisit (tidak mengirim apa pun). Adapter aktif: pengiriman
  nyata oleh worker produksi; kegagalan → ulang +15 menit; ≥5 percobaan → `dead_letter`.
  Endpoint `POST /api/cron/outbox` (header `x-cron-secret` === env CRON_SECRET; tanpa
  env → 503; salah → 401; GET → 405) menguras hingga 50 baris per panggilan — pola
  cron shared hosting (tanpa daemon).
- Dampak: B6-12..B6-14 PASS (tabel keputusan); H6-8..H6-11 PASS (401/401/200 dry-run/405).

## ADR-031 — Rooming list & penugasan bus + scanner bagasi kamera (senior-mode)
- Tanggal: 18 Desember 2026 (Batch 7)
- Keputusan: penempatan kamar (double=2/triple=3/quad=4) dan bus (bawaan 44 kursi, kursi
  unik per bus) adalah kapasitas HARD LIMIT yang divalidasi server di `src/lib/rooming.ts`;
  MySQL baseline membawa CHECK `seat_no <= capacity` & `room_type`. Satu jamaah = tepat
  satu kamar & satu bus per keberangkatan — penugasan ulang = pemindahan (upsert, bukan
  duplikat), pindah antar-kamar/bus memvalidasi kapasitas tujuan tanpa menghitung dirinya.
  Scanner bagasi memakai BarcodeDetector (kamera) dengan FALLBACK input manual yang terekam
  identik; mode senior memperbesar huruf/tombol. Transisi kustodi tetap state machine
  append-only dari ADR-024 — loncatan tahap ditolak.
- Dampak: S7–S9, H7-14..H7-19, H7-22..H7-24 PASS; kapasitas keras e2e (pax ke-3 ditolak
  di kamar double 2/2; kursi ganda ditolak).

## ADR-032 — Komisi strukturen multi-level (maks 3, anti-siklus) + rekap SPT PPh 23
- Tanggal: 18 Desember 2026 (Batch 7)
- Keputusan: baris `CommissionStructure` (downline → upline, level 1..3, bps) mendefinisikan
  rantai upline. Saat penjualan downline terekonsiliasi, kaskade akrual berjalan DALAM
  transisi rekonsiliasi yang sama: L1 baris downline → upline 1; L2 baris upline 1 → upline 2;
  dst. (rantai putus → berhenti deterministik). Komisi struktur memakai receiptId yang sama —
  pembatalan receipt otomatis ikut membatalkan (reversal) seluruh rantai. Validasi server:
  level 1..3, bukan diri sendiri, upline aktif satu tenant, BFS anti-siklus + batas kedalaman
  (3 − level). Rekap SPT Masa PPh 23 = FORMAT UMUM MHUTU (bukan format resmi DJP): agregat
  per masa per agen atas komisi PAID, PPh = pajakKomisi(amount, taxBps) per baris payout;
  ekspor CSV membawa disclaimer eksplisit. RBAC: pajak (FINANCE/DIREKTUR).
- Dampak: S10–S16 PASS (seed rantai AG-003→AG-002→AG-001; P2002 idempoten; mirror kaskade
  10 jt → 40.000 + 25.000); H7-20 (siklus ditolak), H7-21 (rantai sah), H7-10 (SPT CSV).

## ADR-033 — CI ringan GitHub Actions + preflight guard verifikasi
- Tanggal: 18 Desember 2026 (Batch 7)
- Keputusan: `.github/workflows/ci.yml` menjalankan npm ci → prisma generate/db push/seed →
  `npm run verify` (DB 4 suite) → `npm run build` → server produksi → `npm run verify:http`
  (4 suite) pada setiap push/PR ke main. Rahasia demo diisi env CI (VAULT/OTP/CRON_SECRET) —
  tidak ada rahasia produksi di repo. `verify-batch6-http.mjs` diberi preflight: CRON_SECRET
  kosong → berhenti dengan pesan jelas (menggantikan 3 FAIL membingungkan saat env baru).
- Dampak: S23–S25 PASS; total proyek 172 PASS (DB 86 + HTTP 86).

## ADR-034 — Approval workflow perubahan struktur komisi + laporan kepatuhan MLM
- Tanggal: 20 Desember 2026 (Batch 8)
- Keputusan: perubahan/tambahan baris struktur komisi tidak lagi langsung aktif dari satu
  form. FINANCE/DIREKTUR mengusulkan (`CommissionChangeRequest`, status menunggu); hanya
  DIREKTUR yang menyetujui/menolak; penyetujui ≠ pengusul (dijaga di level user id).
  Anti-siklus & validasi rantai dijalankan fail-fast saat usulan (UX) DAN dijalankan ULANG
  saat approval — approval adalah satu-satunya titik otoritatif; baris struktur hanya lahir
  dari usulan disetujui, dalam transaksi yang sama (`aturStruktur`). Audit penuh:
  STRUKTUR_REQUEST_CREATED/_APPROVED/_REJECTED. Satu usulan terbuka per (tenant, downline,
  level) — cegah antrean ganda. Laporan kepatuhan MLM deterministik & explainable (5
  pemeriksaan: bps kumulatif per downline ≤ 100% basis; konsentrasi upline ≥5 downline
  langsung; komisi struktur tanpa penjualan langsung; kedalaman L3 terpakai; usulan
  menunggu) — setiap temuan membawa angka sumbernya; DISCLAIMER eksplisit: alat bantu
  pengawasan internal, BUKAN penilaian/putusan hukum. Ekspor CSV jenis
  `struktur_compliance` (RBAC modul struktur = DIR/FIN). MySQL baseline +1 tabel
  (`commission_change_requests`, CHECK level/bps) → 54 tabel.
- Dampak: verify-batch8.mjs K1–K4, U1–U9 PASS; verify-batch8-http.mjs H8-1..H8-17 PASS
  (e2e usulan→duplikat ditolak→FINANCE tak bisa memutuskan→DIREKTUR menyetujui→struktur
  aktif; siklus & self-approval ditolak server; audit hash-chain tercatat).

## ADR-035 — Auto-assign kamar per gender + duplikasi rooming antar keberangkatan
- Tanggal: 20 Desember 2026 (Batch 8)
- Keputusan: (1) Auto-assign kamar deterministik di `src/lib/rooming.ts`: hanya jamaah
  "ikut" pada booking final TANPA kamar yang diproses; gender L → kelompok pria, P →
  wanita; jamaah tanpa gender TIDAK ditebak — dilewati dan dilaporkan (diisi manual).
  Kamar existing yang seluruh penghuninya satu gender diisi dulu; sisanya buka kamar baru
  bernomor {prefix}{01,02,…}. Kapasitas tetap HARD LIMIT (memakai `tambahRoom` yang sama).
  Audit ROOM_AUTO_RUN + ROOM_ASSIGNED per jamaah. (2) Duplikasi rooming = USULAN AWAL, bukan
  override: menyalin kamar (+opsional bus) dari keberangkatan sumber ke target hanya untuk
  jamaah yang ada di KEDUANYA; yang di target sudah punya kamar/bus dilewati; konflik
  kapasitas/kursi dilaporkan per baris — hard limit tidak pernah dilewati. Audit
  ROOMING_DUPLICATED. (3) FIX BUG BATCH 7 yang ter-expose uji: filter status booking
  tidak konsisten — seed/readiness menghitung hanya booking final
  (pending_payment/confirmed/completed) tetapi ringkasRooming/autoAssign memasukkan booking
  draft. Kini seluruh rooming memakai STATUS_BOOKING_ROOMING yang sama; penugasan manual ke
  pax booking draft ditolak (err=draft) — konsistensi jumlah jamaah di seluruh modul.
- Dampak: verify-batch8.mjs R1–R10 PASS (kapasitas & pemisahan gender di data nyata;
  idempoten; pax tanpa gender tidak ditebak); H8-18..H8-22 PASS (no-op di keberangkatan
  penuh; duplikasi ke diri sendiri ditolak).

## ADR-036 — Rekap SPT Masa PPh 23 print-view (tanpa dependensi PDF baru)
- Tanggal: 20 Desember 2026 (Batch 8)
- Keputusan: halaman cetak `/app/pajak/spt23/cetak?masa=&tahun=` (RBAC modul pajak =
  FIN/DIREKTUR) merender rekap per agen satu masa: NPWP berversi, jumlah bukti, bruto,
  PPh 23, TOTAL, tanda tangan — layout A4 via CSS print + tombol `window.print()`
  (pola PrintButton ADR-012/slip komisi). Tanpa dompdf/tcpdf — cetak PDF dari browser;
  jalur nyata tetap saat porting Laravel. Disclaimer tetap: FORMAT UMUM — BUKAN format
  resmi DJP. Sementara itu gap portabilitas F054 ditutup: bundel `mhutu-export-v1` kini
  memuat SELURUH data tenant Batch 4.5–8 (config, inventaris, manifest, bagasi, survei,
  FX, fee, anomali, broadcast, SOP, action draft, rooming, bus, struktur, usulan) — 45
  kumpulan entitas; manifest sha256 tetap.
- Dampak: verify-batch8.mjs P1–P6 PASS; verify-batch8-http.mjs H8-23..H8-30 PASS
  (FIN 200 / OPS 403; CSV compliance BOM+disclaimer+TOTAL; bundel 45 entitas + sha256).
  Total proyek kini 240 PASS (DB 123 + HTTP 117) — koreksi atas angka 172 di ADR-033
  yang salah aritmetika (batch45 DB = 16, bukan 17).

---

## ADR-037 — AR/AP & Aging sebagai ekstensi Financial Truth (Batch 9)

- **Konteks**: piutang jamaah dan utang pemasok tersebar di modul; belum ada umur jatuh tempo.
- **Keputusan**: bucket aging deterministik (0 / 1–30 / 31–60 / 61–90 / >90 hari) dari tanggal
  jatuh tempo; AR outstanding = invoice − alokasi penerimaan non-reversed; AP outstanding =
  faktur pemasok − pembayaran; pembayaran pemasok = jurnal DR 2-2100 / CR 1-1000 dengan guard
  tidak boleh melebihi outstanding; follow-up penagihan = CrmActivity (kind penagihan).
- **Konsekuensi**: keputusan penagihan/pembayaran berbasis angka yang sama di UI, CSV, dan
  script verifikasi (mirror murni).

## ADR-038 — Aset tetap & penyusutan garis lurus dengan snapshot

- **Keputusan**: monthlyAmount = round((cost − salvage) / life) DISIMPAN saat registrasi
  (snapshot) agar UI/CSV/verifikasi identik; DepreciationRun unik per (tenant, periode);
  jurnal DR 5-5400 / CR 1-1400 berimbang; aset dihapuskan berhenti ikut run berikutnya.
- **Konsekuensi**: satu run per periode (idempoten); disposisi aset dengan jurnal pembalik
  menyusul (di luar run).

## ADR-039 — Pengadaan closed-loop dengan three-way match toleransi 0

- **Keputusan**: PO bergaris (opsional terhubung item gudang) → GR parsial divalidasi kumulatif
  ≤ qty PO (hard limit server) → faktur pemasok bergaris → three-way match PO × GR × faktur:
  harga faktur ≠ harga PO → MISMATCH; qty faktur > qty terima → MISMATCH; qty terima > qty PO →
  MISMATCH; GR belum menutup → PARTIAL (sah). Utang pemasok baru lahir dari faktur terdaftar
  (DR 1-1500 Persediaan utk baris item gudang, 5-5100 utk jasa / CR 2-2100).
- **Konsekuensi**: faktur yang mendahului bukti terima tidak pernah otomatis boleh dibayar —
  keputusan tetap manusia dengan status transparan per baris.

## ADR-040 — Multi-gudang tanpa denormalisasi ganda

- **Keputusan**: saldo per gudang = Σ StockMovement bertanda warehouseId; InventoryItem.qtyOnHand
  tetap = Σ seluruh movement (invariant Batch 5 utuh); transfer = dua movement TRANSFER_OUT/IN;
  stock opname → movement PENYESUAIAN append-only dengan baris diff terdokumentasi.
- **Konsekuensi**: tidak ada saldo ganda yang bisa saling bertentangan; rekonkonsiliasi selalu
  mungkin dari kartu stok.

## ADR-041 — HRIS privacy-first dengan fairness guard (F020/F021/F022)

- **Keputusan**: (a) presensi unik per (karyawan, hari), metode QR/manual, LOKASI bebas-teks
  hanya dicatat dengan consent eksplisit — tanpa koordinat mentah; (b) payroll dua fase
  draft → posting immutable dengan jurnal berimbang DR 5-5500 / CR 2-2500 PPh 21 + CR 2-2600
  potongan + CR 1-1000 neto (identitas gross = pph + net + potongan); tarif TER diisi pengguna
  dari tabel resmi — sistem TIDAK PERNAH menebak pajak (disclaimer di UI & CSV); (c) skrining
  kandidat deterministik dari atribut pekerjaan SAJA (pengalaman 40 / sertifikasi 30 / bahasa
  30 — bobot terbuka) dengan FAIRNESS GUARD yang menolak atribut usia/gender/agama/suku;
  keputusan akhir tetap manusia.
- **Konsekuensi**: gaji hanya untuk DIREKTUR/FINANCE (canSeeMoney + RBAC modul); review hukum
  upah tetap disarankan sebelum produksi.

## ADR-042 — Satu tabel aktivitas CRM untuk semua kontak

- **Keputusan**: CrmActivity tunggal (telepon/WA/kunjungan/email/penagihan/lainnya) dengan
  refType/refPublicId opsional + leadId; penutupan aktivitas WAJIB mengisi outcome (server
  menolak tanpa hasil); Contact 360 = agregasi lintas modul tanpa input ganda; win/loss per
  sumber dengan rate null bila belum ada keputusan; pipeline stagnan >14 hari tanpa aktivitas
  terbuka; referral = agen atau nama kontak.
- **Konsekuensi**: jejak kerja sales tidak bisa menghilang tanpa hasil terdokumentasi.

## ADR-043 — Rencana kerja tahunan EXPLAINABLE (F036)

- **Keputusan**: target bulanan × produk; aktual = receipt non-reversed satu sumber data (F001);
  lensa lingkungan usaha PESTEL dengan BOBOT MILIK TENANT (Σ = 100 wajib, divalidasi server);
  skor = Σ(bobot × skor)/100 — sengaja TIDAK memakai bobot rahasia industri mana pun.
- **Konsekuensi**: angka strategis dapat diaudit sampai ke transaksi kas nyata.

## ADR-044 — Langganan SaaS & kuota tenant BERVERSI (P22)

- **Keputusan**: katalog paket tersimpan di DB (BASIC/PRO/ENTERPRISE, kuota = angka
  eksplisit: pengguna/booking-per-bulan/penyimpanan); langganan tenant BERVERSI —
  perubahan paket TIDAK PERNAH mengubah baris lama (baris lama ditutup `endedAt`,
  baris baru lahir; invariant "tepat satu baris aktif" dijaga kode dan diuji);
  guard kuota booking dijalankan DI SERVER ACTION sebelum transaksi reservasi
  (bukan hanya tampilan); keputusan perubahan paket HANYA DIREKTUR (kontrak SaaS =
  keputusan pemilik entitas, bukan staf finance); metering halaman memakai data
  nyata (user count, booking bulan berjalan non-cancelled, Σ vault sizeBytes) dan
  ambang 80% TERBUKA (bukan ambang rahasia).
- **Konsekuensi**: P22 (SaaS subscription & tenant ops) kini DONE & VERIFIED pada
  demo; tagihan nyata (invoice platform + webhook pembayaran) tetap menunggu
  penyedia pembayaran (F053 studi harga tetap DESIGNED).

## ADR-045 — Retensi data siklus-hidup dengan purge TERAUDIT

- **Keputusan**: purge HANYA menyentuh data siklus pendek — outbox delivered/dead_letter,
  PortalOtp kedaluwarsa, Notification terbaca — dengan jendela retensi per tenant dari
  ConfigItem berversi (retensi_outbox_hari 180 / retensi_otp_hari 90 /
  retensi_notifikasi_hari 365, fallback default). Tabel IMMUTABLE didefinisikan eksplisit
  dan TIDAK PERNAH disentuh: AuditEvent, JournalEntry/Lines, Invoice, Receipt, Booking,
  Commission, RetentionRun. Eksekusi lewat cron `/api/cron/purge` (x-cron-secret, 503
  tanpa env, 401 salah, 405 GET, idempoten — pola identik ADR-030) atau manual oleh
  DIREKTOR dari halaman audit; batas 200 baris/kategori per run (FIFO); setiap run
  mencatat RetentionRun append-only + AuditEvent RETENTION_PURGE — purge tidak boleh
  menjadi operasi gelap.
- **Konsekuensi**: utang teknis Batch 1 #3 (soft delete & retention policy) ditutup
  untuk data siklus pendek; buku besar & audit tetap selamanya (kepatuhan).

## ADR-046 — Hardening otomatis: IDOR lintas-tenant + concurrency anti-oversell

- **Keputusan**: suite verifikasi Batch 10 menambahkan dua kelas uji serangan yang
  sebelumnya hanya diuji manual: (1) **IDOR lintas-tenant** — tenant uji ephemeral
  mencoba membaca resource tenant lain (jamaah, keberangkatan, langganan) dan
  sebaliknya; semua HARUS 404/redirect (deny-by-default terbukti, bukan diasumsikan);
  (2) **concurrency anti-oversell nyata lewat HTTP** — 10 booking paralel pada
  keberangkatan 3 kursi → HARIS tepat 3 sukses dan 7 ditolak `err=oversell`, reserved
  final == 3. Antrean tulis SQLite demo dituntun dengan `connection_limit=1` +
  `pool_timeout/socket_timeout` dan timeout transaksi booking dinaikkan (90 dtk) agar
  guard yang menolak, bukan lock death — pada produksi MySQL perilaku guard identik
  (row lock + innodb_lock_wait_timeout).
- **Konsekuensi**: utang teknis Batch 1 #1 (concurrency anti-oversell) & #2 (uji
  negatif IDOR otomatis) RESMI DITUTUP; klaim keamanan kini berbukti eksekusi.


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

## ADR-049 — Branding Resmi MHUTU & Landing "Grand Luxe" (Batch 12)

**Tanggal.** 20 Desember 2026

**Konteks.** Logo resmi MHUTU (bintang delapan hijau + Ka'bah + pita "MHUTU — Manajemen
Haji & Umrah Terpadu — Zero Risk & Zero Complain") final dan diserahkan pemilik. Landing
publik sebelumnya memakai ikon generik tanpa identitas visual resmi, dan belum memamerkan
bukti agregat proyek (469 PASS, 80 model, 81 tabel, 45 ADR) secara langsung.

**Keputusan.**

1. **Logo resmi menjadi aset produk**: `public/logo-mhutu.png` (512px, transparan,
   teroptimasi) untuk navbar/hero/footer; ikon PWA 192/512 diregenerasi dari logo
   (latar putih, badge terpusat); favicon ikut logo; OG image 1200x630 dibuat dari
   palet "Midnight Ka'bah Luxe" + logo.
2. **Landing direkonstruksi penuh (14 seksi)**: hero grand (logo + strip statistik
   nyata + mock dashboard + kartu bukti mengambang), trust strip, masalah→jawaban,
   5 kartu peran RBAC, showcase Tanya Data ber-sitasi record + usulan tindakan
   human-in-the-loop, 9 modul + peta 30+ rute kerja, 6 bukti keamanan (MFA TOTP,
   AES-256-GCM, audit hash-chain 5.200 event/84 ms, isolasi tenant, anti-oversell
   10→3, retensi ter-audit), 4 langkah alur, katalog harga Basic/Pro/Enterprise
   dari DB (labeled katalog demo), tata kelola batas, FAQ accordion murni CSS,
   CTA, footer ber-logo.
3. **Ringan tetap hukum**: tanpa dependensi baru, tanpa client JS baru, animasi hanya
   transform/opacity (GPU) — logo PNG terbesar 91 KB; total aset baru < 300 KB.
4. **Klaim tetap jujur**: semua angka dari bukti repo; harga diberi label "katalog
   demo — bukan penawaran mengikat"; disclaimer SISKOHAT/Siskopatuh/Nusuk dan data
   sintetis dipertahankan di hero, harga, dan footer.
5. **Demo GitHub Pages disinkron**: logo di nav/hero/footer/sidebar SPA, favicon,
   og:image, strip statistik 469/80/81/45, kartu fitur Batch 12, roadmap Phase 12
   SELESAI + Phase 13 Produksi Nyata TERJADWAL, footer demo.html Batch 8→12
   (240→469 PASS).

**Alternatif yang ditolak.** (a) Framework animasi (framer-motion/GSAP) — melanggar
batas ringan; (b) foto stok haji/umrah — beban besar & risiko hak cipta; (c) klaim
angka lebih besar dari bukti — melanggar prinsip Section 7.

**Konsekuensi.** Identitas visual MHUTU kini konsisten app + Pages + PWA + share preview;
landing memamerkan bukti kuantitatif sejak scroll pertama; sisa: foto/hero image
produksi bila pemilik menyediakan aset resmi.

## ADR-050 — Rebrand Total "Zamrud Haji Luxe" dari Logo Resmi (Batch 13)

- Status: ACCEPTED
- Tanggal: 20 Desember 2026
- Konteks: Tema "Midnight Ka'bah Luxe" (navy #040b1c + emas #d4af37) tidak selaras
  dengan logo resmi MHUTU (bintang segi delapan hijau + pita hijau-putih); pemilik
  menolak versi logo transparan dan meminta seluruh pewarnaan diturunkan dari logo
  resmi berlatar putih (logo mhutu ok big jpg.jpg, 1022x1256).
- Ekstraksi warna numerik (PIL, sampling penuh): zamrud bintang #00984B
  (25,6% piksel), hijau hutan pita #114D34 (rata-rata klaster #124D35), putih
  #FFFFFF (50,9%).
- Keputusan palet "Zamrud Haji Luxe":
  - Pine (hijau hutan, dari pita): pine-950 #061B12 … pine-800 #114D34 … pine-50 #EEF7F2
    — identitas utama, hero, navbar, footer, sidebar.
  - Zamrud (emerald, dari bintang): zamrud-500 #00984B (aksen brand eksak),
    zamrud-600 #008040 (CTA teks putih), zamrud-300 #66D5A2 (aksen di latar gelap).
  - Netral slate dipertahankan untuk teks isi; latar halaman #FAFDFB→#F1F7F3
    (putih kehijauan gading).
- Uji kontras numerik (skrip WCAG 2.2): 21/21 kombinasi kunci LULUS AA setelah
  CTA dinaikkan ke #008040 (5,05:1), gradien CTA puncak #028645 (4,67:1), placeholder
  slate-400→slate-500 (4,76:1). Catatan: putih di atas #00984B hanya 3,75:1 —
  hanya untuk teks besar; CTA teks kecil wajib zamrud-600.
- Implementasi:
  - Token: @theme pine-*/zamrud-* menggantikan navy-*/gold-* (rename mekanis
    59 file, nol sisa); :root --mhutu-* design tokens.
  - Aset dari logo resmi (bukan transparan): public/logo-mhutu.jpg (38 KB, latar
    putih, di dalam .logo-chip putih ber-cincin zamrud), ikon PWA 192/512 rounded
    app-style, favicon.ico, og-mhutu.jpg 1200x630 gradient zamrud + logo + wordmark,
    docs/assets/logo-mhutu.jpg — PNG transparan lama dihapus.
  - Demo Pages: nilai var pine/zamrud baru, chip logo putih, hero gradient zamrud,
    btn-zamrud #008040+putih, kartu fitur Batch 13 + koreksi deskripsi logo
    (bukan "Ka'bah" — bintang-8 + pita MHUTU).
  - manifest theme_color #114D34 / background #061B12; layout themeColor #061B12.
- Alternatif yang ditolak: (a) tetap navy+emas — kontradiksi identitas logo;
  (b) logo transparan hasil cutout — kualitas buruk (ditolak pemilik); (c) emas
  sebagai aksen sekunder — tidak ada dalam logo, melanggar prinsip 100% turunan logo.
- Konsekuensi: satu sumber kebenaran warna (logo) di app + Pages + PWA + OG share;
  dokumentasi ini + checkpoint Batch 13 disinkron; angka verifikasi 469 tidak berubah.

---

## ADR-051 — Sesi signed-token server-side: rotasi + daftar perangkat aktif (Batch 14)

**Tanggal:** 22 Desember 2026 · **Status:** DITERIMA (diimplementasi & terverifikasi)

**Konteks.** Sejak Batch 1, cookie sesi menyimpan id pengguna mentah
(`mhutu_demo_session=<id>`): siapa pun yang menebak atau merekam id dapat menyamar
sebagai pengguna mana pun; tidak ada pencabutan server-side, tidak ada inventaris
perangkat, dan cookie yang dicuri tidak dapat dipatahkan. MASTER_BACKLOG (Sisa
Batch 11+) dan rekomendasi Batch 13 menetapkan "sesi signed-token (bukan id) +
rotasi + daftar perangkat" sebagai utang keamanan prioritas.

**Keputusan.**
- Cookie = `v1.<token-256bit>.<HMAC-SHA256>`; kunci HMAC diturunkan scrypt dari
  `SESSION_SECRET` (fallback `OTP_SECRET` → `VAULT_SECRET`) — pola kripto ADR-028;
  tanpa dependensi baru (konvensi proyek).
- DB menyimpan `sha256(token)` saja (`UserSession.tokenHash` UNIQUE) + tokenPrefix
  12 karakter pertama (identifikasi tampilan, bukan rahasia) + metadata perangkat
  (UA dipangkas 250 char; label perangkat diturunkan saat render).
- Fail-closed menyeluruh: format lain (termasuk cookie legacy id-mentah), MAC salah,
  sesi dicabut, sesi kedaluwarsa (12 jam), tenant suspended → semuanya ditolak.
- Rotasi: ganti sandi (P23) → token perangkat ini dirotasi (token lama mati,
  perangkat tetap masuk) + SEMUA sesi perangkat lain dicabut (rotasi_sandi) —
  selaras OWASP Session Management.
- Pencabutan server-side: logout, cabut satu perangkat, cabut semua perangkat lain
  — kepemilikan sesi divalidasi server (anti-IDOR); teraudit penuh:
  SESSION_CREATED / SESSION_ROTATED / SESSION_REVOKED / SESSION_REVOKED_OTHERS.
- Daftar perangkat aktif di /app/keamanan (semua peran): perangkat (dari UA),
  prefix token, jalur masuk (sandi/TOTP/kode cadangan), terakhir aktif, kedaluwarsa.
- lastSeenAt di-throttle 1 tulisan/menit/sesi; `COOKIE_SECURE=1` menyalakan bendera
  Secure di belakang ingress TLS.
- Model baru `UserSession`: 81 model / 82 tabel MySQL ekuivalen.

**Alternatif yang ditolak.** (a) JWT stateless murni — pencabutan mustahil tanpa
daftar hitam (tetap butuh state); (b) cookie id + binding IP — rapuh di NAT/mobile
dan tidak memberi inventaris perangkat; (c) pustaka eksternal (next-auth dll) —
melanggar konvensi tanpa-dependensi-hosting proyek.

**Konsekuensi.** 7 suite HTTP yang semula memalsukan cookie id-mentah dinaikkan
kelas menanam sesi nyata bertanda tangan; penolakan cookie lama kini adalah
perilaku yang DIUJI (H14-6..8). Total verifikasi 469 → **530 PASS**
(DB 274 + HTTP 256).
