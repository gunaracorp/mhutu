# 07 — Functional Specification & Acceptance Criteria
Versi v1.2 · Status: ACCEPTED · Bukti: verify-batch45 (16/16) + verify-batch45-http (18/18)

## Kriteria penerimaan inti (dipakai di setiap batch)
1. Ledger seimbang setelah SEMUA alur (invoice, receipt, komisi, payout, refund full/partial).
2. Hard gate blocked → release DILARANG, berapa pun skor kesiapan.
3. Tanpa sesi → redirect; peran salah → ditolak (deny-by-default) untuk setiap halaman & API.
4. Query lintas tenant selalu nihil (tenant scoping server-side).
5. Transisi di luar state machine ditolak server.
6. Jurnal tidak bisa tidak berimbang; koreksi hanya entry pembalik.
7. Audit: tiap mutasi menulis event + outbox; rantai hash terverifikasi; tamper terdeteksi.
8. Ekspor: manifest + sha256; total laporan = total sumber.
9. Tanya Data: metrik uang menolak peran tanpa akses; intent asing → abstain.
10. PO terpenuhi tanpa bukti → ditolak; SLA < 3 sampel → skor ditahan.

## Kasus uji utama terverifikasi
- Refund parsial cicilan 1/2 + penuh → kas & piutang benar, neraca tetap D=K (Batch 4).
- Akrual komisi tiered (Gold 2,5%) + payout dengan potongan PPh 23 ke akun 2-2300.
- Tamper simulasi in-memory → hash beda pada entryNo terkait (DB tidak diubah).
- statusEfektif kebijakan: 5 kasus tanggal (berlaku/akan/kedaluwarsa/review/dicabut).
- Isolasi tenant dengan tenant sekunder sementara → cross-read nihil.

## Kriteria belum terverifikasi (jujur)
- Rate limit login: IMPLEMENTED (in-memory) — uji tembak berulang belum dijalankan.
- Deny metrik uang di aksi Tanya Data: IMPLEMENTED — e2e server-action menyusul.
- Konkurensi booking (anti-oversell atomik): MySQL FOR UPDATE = Fase 25.
