# 05 — Business Process & Service Blueprint
Versi v1.1 · Status: ACCEPTED (alur inti) · RACI ringkas

## Alur vertikal end-to-end (P0–P1)
1. **Akuisisi** — Lead masuk (form/agen/pameran) → consent → owner → follow-up (SLA reminder) → kualifikasi → konversi jamaah (tanpa input ganda).
2. **Katalog** — Paket → keberangkatan (kapasitas, cutoff, harga) → publikasi.
3. **Transaksi** — Booking (hold seat) → invoice → cicilan/bukti bayar → rekonsiliasi (exact match) → konfirmasi (guard: lunas + terekonsiliasi).
4. **Kesiapan** — Checklist dokumen per jamaah (masa berlaku, sumber aturan = Policy) → H-minus tasks per pemilik → hard gates (legal/visa/kontrak vendor) → manifest & rooming (berversi).
5. **Perjalanan & pulang** — Kasus insiden/komplain (bukti + eskalasi) → penyelesaian → survei → alumni.
6. **Keuangan** — Setiap mutasi → jurnal double-entry immutable + pembalik → neraca/rekap → komisi akrual-akurat + payout (PPh 23) → refund multi-approval.

## Exception paths
Eksepsi rekonsiliasi (antrean review), refund parsial/penuh (multi-level), dispute vendor
(PO bermasalah + kasus), dokumen ditolak (alasan + reupload), lead hilang (alasan).

## RACI ringkas
| Proses | R | A | C/I |
|---|---|---|---|
| Lead → booking | SALES | DIREKTUR | OPERASIONAL |
| Rekonsiliasi & jurnal | FINANCE | DIREKTUR | KEPATUHAN (audit) |
| Refund proses | FINANCE | DIREKTUR (L1) → FINANCE (L2) | Jamaah (notif) |
| Keberangkatan release | OPERASIONAL | DIREKTUR | KEPATUHAN (hard gates) |
| PO pemasok | OPERASIONAL | DIREKTUR | FINANCE (kurs/biaya) |
| Kasus & insiden | OPERASIONAL | DIREKTUR | KEPATUHAN |
