# 04 — Regulatory Applicability Register
Versi v1.1 · Status: DESIGNED (kerangka) · Tinjauan hukum formal = prasyarat go-live

## Kerangka
Aturan TIDAK di-hardcode. Registry kebijakan (modul Kepatuhan) menyimpan per entri:
yurisdiksi (id/sa/global), penerbit, URL sumber, tanggal verifikasi, versi, tanggal efektif
& akhir, jadwal review, pemilik, status, peta dampak. Status efektif dihitung dari tanggal
(deterministik, diuji). Entri pada demo = CONTOH SINTETIS berlabel "(contoh demo)".

## Kelompok regulasi yang relevan (menunggu verifikasi sumber resmi)
| Kelompok | Yurisdiksi | Dampak ke modul | Status |
|---|---|---|---|
| Izin penyelenggaraan travel haji/umrah (PIHK/PPIU/KBIHU) | ID | Booking, keberangkatan, marketing | DESIGNED — entri registry saat data resmi tersedia |
| Ketentuan dokumen jamaah (paspor/visa) | ID + SA | Checklist dokumen, gate keberangkatan | DESIGNED |
| Perlindungan data pribadi & consent | ID (dan SA saat lintas batas) | Consent, retensi, ekspor, redaksi AI | IMPLEMENTED (consent + retensi catatan); review hukum BLOCKED |
| Perlindungan dana titipan jamaah | ID | Pemisahan kas, jurnal, laporan | IMPLEMENTED (flag + proyeksi kas terpisah); policy akuntansi menunggu review |
| PPh 23 atas komisi jasa | ID | Payout komisi, bukti potong, laporan | IMPLEMENTED, NOT VERIFIED (bukan format SPT resmi) |
| Perlindungan konsumen & komplain | ID | Case management, SLA | IMPLEMENTED (kasus + resolusi) |

## Aturan main
1. Tidak ada klaim kepatuhan regulator tanpa bukti.
2. Integrasi platform pemerintah hanya lewat jalur resmi yang diotorisasi (tanpa scraping).
3. Legal counsel review sebelum go-live produksi (Gate G-legal).
