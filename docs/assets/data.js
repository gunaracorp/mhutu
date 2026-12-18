// MHUTU — Data demo sintetis (bukan data jamaah sungguhan)
// Cermin dari prisma/seed.mjs aplikasi asli — dipakai oleh docs/assets/app.js
window.MHUTU_DATA = {
  tenant: { name: "Travel Amanah Nusantara (Demo)", slug: "amanah-demo" },

  users: [
    { id: 1, name: "Hj. Suryadi Wibowo", email: "direktur@demo.mhutu.id", role: "DIREKTUR" },
    { id: 2, name: "Rina Marlina", email: "finance@demo.mhutu.id", role: "FINANCE" },
    { id: 3, name: "Bayu Prasetyo", email: "sales@demo.mhutu.id", role: "SALES" },
    { id: 4, name: "Ahmad Fauzi", email: "ops@demo.mhutu.id", role: "OPERASIONAL" },
    { id: 5, name: "Dra. Halimah Zahra", email: "compliance@demo.mhutu.id", role: "KEPATUHAN" },
  ],

  agents: [
    { id: 1, code: "AG-001", name: "Agen Cahaya Madinah", phone: "+62 812-3300-1101", mode: "rate_bps", rateBps: 250, fixed: 0, target: 500000000, taxBps: 200, status: "aktif" },
    { id: 2, code: "AG-002", name: "Mitra Safwa Travel", phone: "+62 813-4400-2202", mode: "fixed", rateBps: 0, fixed: 500000, target: 200000000, taxBps: 200, status: "aktif" },
    { id: 3, code: "AG-003", name: "Agen Batu Hijau", phone: "+62 811-5500-3303", mode: "rate_bps", rateBps: 150, fixed: 0, target: 150000000, taxBps: 0, status: "aktif" },
    { id: 4, code: "AG-004", name: "Agen Nur Filrah", phone: "+62 812-6600-4404", mode: "tiered", rateBps: 0, fixed: 0, target: 300000000, taxBps: 200, status: "aktif" },
  ],

  // Batch 4 (ADR-012): tingkatan komisi bertingkat — tier tertinggi yang tercapai oleh kumulatif terekonsiliasi
  tiers: [
    { name: "Silver", min: 0, rateBps: 150 },
    { name: "Gold", min: 100000000, rateBps: 250 },
    { name: "Platinum", min: 300000000, rateBps: 350 },
  ],

  packages: [
    { id: 1, code: "PKG-UMR-009", name: "Umrah Reguler 9 Hari", type: "umrah", days: 9, price: 28500000, status: "published", desc: "Makkah 5 malam + Madinah 4 malam, hotel bintang 4, naik Garuda." },
    { id: 2, code: "PKG-UMR-T12", name: "Umrah Plus Turki 12 Hari", type: "umrah_plus", days: 12, price: 36900000, status: "published", desc: "Makkah-Madinah + Istanbul & Bursa, program wisata halal." },
    { id: 3, code: "PKG-HJK-012", name: "Haji Khusus Furoda 12 Hari", type: "haji_khusus", days: 12, price: 89500000, status: "published", desc: "Masyair terdekat, makanan Indonesia, pembimbing 1:40." },
  ],

  departures: [
    { id: 1, code: "UMR-0101", packageId: 1, date: "2027-01-18", capacity: 40, reserved: 37, status: "open", cutoff: "2026-12-25",
      readiness: [
        { code: "paspor", label: "Kelengkapan paspor", status: "ready", hard: false },
        { code: "visa", label: "Visa & Nusuk (simulasi)", status: "ready", hard: false },
        { code: "perlengkapan", label: "Koper & seragam", status: "at_risk", hard: false },
        { code: "hotel", label: "Kwitansi hotel", status: "blocked", hard: true },
        { code: "bus", label: "Armada bus Makkah-Madinah", status: "ready", hard: false },
      ] },
    { id: 2, code: "UMR-V0203", packageId: 2, date: "2027-02-22", capacity: 30, reserved: 22, status: "open", cutoff: "2027-01-20",
      readiness: [
        { code: "paspor", label: "Kelengkapan paspor", status: "ready", hard: false },
        { code: "visa", label: "Visa & Nusuk (simulasi)", status: "ready", hard: false },
        { code: "perlengkapan", label: "Koper & seragam", status: "ready", hard: false },
        { code: "hotel", label: "Kwitansi hotel", status: "ready", hard: true },
        { code: "bus", label: "Armada bus Makkah-Madinah", status: "ready", hard: false },
      ] },
    { id: 3, code: "UMR-0202", packageId: 1, date: "2027-03-15", capacity: 40, reserved: 13, status: "open", cutoff: "2027-02-15",
      readiness: [
        { code: "paspor", label: "Kelengkapan paspor", status: "unknown", hard: false },
        { code: "visa", label: "Visa & Nusuk (simulasi)", status: "unknown", hard: false },
        { code: "perlengkapan", label: "Koper & seragam", status: "unknown", hard: false },
        { code: "hotel", label: "Kwitansi hotel", status: "unknown", hard: true },
        { code: "bus", label: "Armada bus Makkah-Madinah", status: "unknown", hard: false },
      ] },
    { id: 4, code: "HJK-0401", packageId: 3, date: "2027-05-10", capacity: 45, reserved: 31, status: "closed", cutoff: "2027-04-01", readiness: [] },
    { id: 5, code: "UMR-0501", packageId: 1, date: "2026-12-02", capacity: 40, reserved: 40, status: "completed", cutoff: "2026-11-01", readiness: [] },
  ],

  pilgrims: [
    { id: 1, name: "Nurhayati Simatupang", gender: "P", umur: 51, phone: "+62 812-9000-1127", passport: "X1••••4729", expiry: "2029-03-15" },
    { id: 2, name: "Suherman", gender: "L", umur: 54, phone: "+62 812-9000-2001", passport: "X2••••8831", expiry: "2028-08-02" },
    { id: 3, name: "Abdullah Syafiq", gender: "L", umur: 38, phone: "+62 811-9000-1128", passport: "A1••••5562", expiry: "2027-02-20" },
    { id: 4, name: "Maryam Ulfa", gender: "P", umur: 36, phone: "+62 812-9000-3002", passport: "A1••••9044", expiry: "2029-01-10" },
    { id: 5, name: "Hendra Gunawan", gender: "L", umur: 45, phone: "+62 813-7000-4401", passport: "H3••••2210", expiry: "2030-05-11" },
    { id: 6, name: "Siti Rohmah", gender: "P", umur: 48, phone: "+62 813-7000-4402", passport: "H3••••2211", expiry: "2030-05-11" },
    { id: 7, name: "Faqihuddin Al-Aydrus", gender: "L", umur: 29, phone: "+62 812-6000-7711", passport: "F7••••9001", expiry: "2031-02-18" },
    { id: 8, name: "Aisyah Putri Ramadhani", gender: "P", umur: 26, phone: "+62 812-6000-7712", passport: "F7••••9002", expiry: "2031-02-18" },
    { id: 9, name: "Zainal Abidin", gender: "L", umur: 57, phone: "+62 811-2000-8831", passport: "Z9••••1103", expiry: "2027-11-30" },
    { id: 10, name: "Hj. Badriyah Hasan", gender: "P", umur: 60, phone: "+62 811-2000-8832", passport: "Z9••••1104", expiry: "2027-11-30" },
    { id: 11, name: "Ilham Maulana", gender: "L", umur: 33, phone: "+62 812-8000-5510", passport: "I2••••3388", expiry: "2029-07-22" },
    { id: 12, name: "Khadijah Nur Fadhilah", gender: "P", umur: 31, phone: "+62 812-8000-5511", passport: "I2••••3389", expiry: "2029-07-22" },
  ],

  leads: [
    { id: 1, name: "Rizki Pratama", source: "Instagram", status: "baru", assigned: 3, note: "Tanya paket umrah keluarga 4 orang.", date: "2026-12-14" },
    { id: 2, name: "Keluarga Bpk. Wijaya", source: "WhatsApp", status: "dihubungi", assigned: 3, note: "Minat UMR-V0203, minta rundown hotel.", date: "2026-12-13" },
    { id: 3, name: "Ust. Abdullah Hakim", source: "Referral", status: "kualifikasi", assigned: 3, note: "Rombongan 25 jamaah, target berangkat Ramadhan.", date: "2026-12-11" },
    { id: 4, name: "Dewi Anggraeni", source: "Pameran", status: "konversi", assigned: 3, note: "Konversi ke jamaah #11 Ilham Maulana.", date: "2026-12-05" },
    { id: 5, name: "H. Mahmud", source: "Google", status: "hilang", assigned: 3, note: "Pilih kompetitor (harga).", date: "2026-11-28" },
    { id: 6, name: "Ratna Sari", source: "Walk-in", status: "baru", assigned: null, note: "Belum di-follow-up.", date: "2026-12-17" },
  ],

  bookings: [
    { id: 1, code: "BKG-2026-001", departureId: 1, agentId: null, status: "confirmed", net: 57000000, pilgrims: [1, 2] },
    { id: 2, code: "BKG-2026-002", departureId: 1, agentId: null, status: "pending_payment", net: 57000000, pilgrims: [5, 6] },
    { id: 3, code: "BKG-2026-003", departureId: 2, agentId: null, status: "draft", net: 110700000, pilgrims: [7, 8, 3] },
    { id: 4, code: "BKG-2026-004", departureId: 2, agentId: 1, status: "confirmed", net: 147600000, pilgrims: [8, 9, 10, 11] },
    { id: 5, code: "BKG-2026-005", departureId: 2, agentId: null, status: "pending_payment", net: 52000000, pilgrims: [12, 4] },
    { id: 6, code: "BKG-2026-006", departureId: 3, agentId: 2, status: "draft", net: 57000000, pilgrims: [9, 10] },
    { id: 7, code: "BKG-2026-007", departureId: 3, agentId: 3, status: "pending_payment", net: 55500000, pilgrims: [11, 12] },
    { id: 8, code: "BKG-2026-008", departureId: 5, agentId: null, status: "completed", net: 57000000, pilgrims: [1, 2] },
    { id: 9, code: "BKG-2026-009", departureId: 5, agentId: null, status: "completed", net: 28500000, pilgrims: [4] },
    { id: 10, code: "BKG-2026-010", departureId: 3, agentId: 4, status: "confirmed", net: 114000000, pilgrims: [3, 4, 7, 8] },
    { id: 11, code: "BKG-2026-011", departureId: 2, agentId: 4, status: "pending_payment", net: 73800000, pilgrims: [5, 6] },
  ],

  invoices: [
    { id: 1, number: "INV-2026-0001", bookingId: 1, status: "paid", total: 57000000, due: "2026-12-28", issued: "2026-11-28" },
    { id: 2, number: "INV-2026-0002", bookingId: 2, status: "partially_paid", total: 57000000, due: "2027-01-02", issued: "2026-12-01" },
    { id: 3, number: "INV-2026-0003", bookingId: 3, status: "draft", total: 110700000, due: null, issued: null },
    { id: 4, number: "INV-2026-0004", bookingId: 4, status: "paid", total: 147600000, due: "2027-01-01", issued: "2026-12-02" },
    { id: 5, number: "INV-2026-0005", bookingId: 5, status: "overdue", total: 52000000, due: "2026-12-15", issued: "2026-11-20" },
    { id: 6, number: "INV-2026-0006", bookingId: 6, status: "draft", total: 57000000, due: null, issued: null },
    { id: 7, number: "INV-2026-0007", bookingId: 7, status: "issued", total: 55500000, due: "2027-01-10", issued: "2026-12-10" },
    { id: 8, number: "INV-2026-0008", bookingId: 8, status: "paid", total: 57000000, due: "2026-11-14", issued: "2026-10-15" },
    { id: 9, number: "INV-2026-0009", bookingId: 10, status: "paid", total: 114000000, due: "2026-12-14", issued: "2026-12-12" },
    { id: 10, number: "INV-2026-0010", bookingId: 11, status: "partially_paid", total: 73800000, due: "2027-01-15", issued: "2026-12-15" },
  ],

  receipts: [
    { id: 1, number: "RCP-2026-0001", bookingId: 1, invoiceId: 1, channel: "transfer_bca", ref: "BCA/FT/20261129/0091", amount: 30000000, status: "reconciled", received: "2026-11-29", allocations: [{ invoiceId: 1, amount: 30000000 }] },
    { id: 2, number: "RCP-2026-0002", bookingId: 1, invoiceId: 1, channel: "va_mandiri", ref: "MDR/VA/95620212", amount: 27000000, status: "reconciled", received: "2026-12-04", allocations: [{ invoiceId: 1, amount: 27000000 }] },
    { id: 3, number: "RCP-2026-0003", bookingId: 2, invoiceId: 2, channel: "transfer_bca", ref: "BCA/FT/20261214/0310", amount: 30000000, status: "pending_reconciliation", received: "2026-12-14", allocations: [{ invoiceId: 2, amount: 30000000 }] },
    { id: 4, number: "RCP-2026-0004", bookingId: 4, invoiceId: 4, channel: "va_mandiri", ref: "MDR/VA/95620881", amount: 80000000, status: "reconciled", received: "2026-12-09", allocations: [{ invoiceId: 4, amount: 80000000 }] },
    { id: 5, number: "RCP-2026-0007", bookingId: 4, invoiceId: 4, channel: "gateway", ref: "GW/XND/78841", amount: 10000000, status: "exception", received: "2026-12-16", note: "Nomor referensi tidak ditemukan pada mutasi bank — perlu cek manual finance.", allocations: [{ invoiceId: 4, amount: 10000000 }] },
    { id: 6, number: "RCP-2026-0005", bookingId: 8, invoiceId: 8, channel: "transfer_bca", ref: "BCA/FT/20261018/0442", amount: 57000000, status: "reconciled", received: "2026-10-18", allocations: [{ invoiceId: 8, amount: 57000000 }] },
    { id: 7, number: "RCP-2026-0006", bookingId: 9, invoiceId: null, channel: "tunai", ref: null, amount: 28500000, status: "reconciled", received: "2026-10-19", note: "Diterima kantor cabang, bukti kwitansi No. 452.", allocations: [] },
    { id: 8, number: "RCP-2026-0009", bookingId: 10, invoiceId: 9, channel: "va_mandiri", ref: "MDR/VA/95621002", amount: 114000000, status: "reconciled", received: "2026-12-15", allocations: [{ invoiceId: 9, amount: 114000000 }] },
    { id: 9, number: "RCP-2026-0008", bookingId: 11, invoiceId: 10, channel: "transfer_bca", ref: "BCA/FT/20261217/0712", amount: 40000000, status: "pending_reconciliation", received: "2026-12-17", allocations: [{ invoiceId: 10, amount: 40000000 }] },
  ],

  commissions: [
    { id: 1, number: "KMS-2026-0001", agentId: 1, bookingId: 4, receiptId: 4, basis: 80000000, rateBps: 250, tierName: null, amount: 2000000, status: "accrued", accrualAt: "2026-12-09", paidAt: null, payoutRef: null, journalRef: "JRN-2026-0015" },
    { id: 2, number: "KMS-2026-0002", agentId: 4, bookingId: 10, receiptId: 8, basis: 114000000, rateBps: 250, tierName: "Gold", amount: 2850000, status: "accrued", accrualAt: "2026-12-15", paidAt: null, payoutRef: null, journalRef: "JRN-2026-0018" },
  ],

  refunds: [
    { id: 1, number: "RFD-2026-0001", kind: "full", cicilanNo: 1, cicilanTotal: 1, bookingId: 9, receiptId: 7, amount: 28500000, reason: "Pembatalan paket oleh jamaah sebelum manasik akhir — dana dikembalikan penuh via transfer BCA (demo).", channel: "transfer_bca", status: "pending", requestedBy: "Rina Marlina", approvedBy1: null, approvedBy2: null, createdAt: "2026-12-17", journalRef: null },
    { id: 2, number: "RFD-2026-0002", kind: "partial", cicilanNo: 1, cicilanTotal: 2, bookingId: 4, receiptId: 4, amount: 20000000, reason: "Satu jamaah batal — refund cicilan pertama; sisanya cicilan kedua bulan depan.", channel: "transfer_bca", status: "approved_l1", requestedBy: "Rina Marlina", approvedBy1: "Hj. Suryadi Wibowo", approvedBy2: null, createdAt: "2026-12-17", journalRef: null },
  ],

  // Jurnal double-entry (neraca saldo dihitung live dari baris-baris ini)
  journal: [
    { no: "JRN-2026-0001", date: "2026-10-01", memo: "Saldo awal demo: kas, ekuitas & utang pemasok", source: "OPENING", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 125000000, k: 0 }, { a: "3-3100", n: "Ekuitas Pemilik", d: 0, k: 100000000 }, { a: "2-2100", n: "Utang Pemasok", d: 0, k: 25000000 } ] },
    { no: "JRN-2026-0002", date: "2026-10-15", memo: "Penerbitan invoice INV-2026-0008 — BKG-2026-008", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 57000000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 57000000 } ] },
    { no: "JRN-2026-0003", date: "2026-11-20", memo: "Penerbitan invoice INV-2026-0005 — BKG-2026-005", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 52000000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 52000000 } ] },
    { no: "JRN-2026-0004", date: "2026-11-28", memo: "Penerbitan invoice INV-2026-0001 — BKG-2026-001", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 57000000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 57000000 } ] },
    { no: "JRN-2026-0005", date: "2026-12-01", memo: "Penerbitan invoice INV-2026-0002 — BKG-2026-002", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 57000000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 57000000 } ] },
    { no: "JRN-2026-0006", date: "2026-12-02", memo: "Penerbitan invoice INV-2026-0004 — BKG-2026-004", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 147600000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 147600000 } ] },
    { no: "JRN-2026-0007", date: "2026-10-18", memo: "Penerimaan terekonsiliasi RCP-2026-0005 — INV-2026-0008", source: "AUTO_RECEIPT", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 57000000, k: 0 }, { a: "1-1300", n: "Piutang Jamaah", d: 0, k: 57000000 } ] },
    { no: "JRN-2026-0008", date: "2026-11-29", memo: "Penerimaan terekonsiliasi RCP-2026-0001 — INV-2026-0001", source: "AUTO_RECEIPT", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 30000000, k: 0 }, { a: "1-1300", n: "Piutang Jamaah", d: 0, k: 30000000 } ] },
    { no: "JRN-2026-0009", date: "2026-12-04", memo: "Penerimaan terekonsiliasi RCP-2026-0002 — INV-2026-0001", source: "AUTO_RECEIPT", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 27000000, k: 0 }, { a: "1-1300", n: "Piutang Jamaah", d: 0, k: 27000000 } ] },
    { no: "JRN-2026-0010", date: "2026-12-09", memo: "Penerimaan terekonsiliasi RCP-2026-0004 — INV-2026-0004", source: "AUTO_RECEIPT", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 80000000, k: 0 }, { a: "1-1300", n: "Piutang Jamaah", d: 0, k: 80000000 } ] },
    { no: "JRN-2026-0011", date: "2026-12-05", memo: "Beban perlengkapan jamaah & sewa bus manasik (demo)", source: "MANUAL", lines: [
      { a: "5-5100", n: "Beban Operasional", d: 12500000, k: 0 }, { a: "1-1000", n: "Kas & Bank", d: 0, k: 12500000 } ] },
    { no: "JRN-2026-0015", date: "2026-12-09", memo: "Akrual komisi agen KMS-2026-0001 — Agen Cahaya Madinah (BKG-2026-004)", source: "AUTO_COMMISSION", lines: [
      { a: "5-5200", n: "Beban Komisi Agen", d: 2000000, k: 0 }, { a: "2-2200", n: "Utang Komisi Agen", d: 0, k: 2000000 } ] },
    { no: "JRN-2026-0016", date: "2026-12-12", memo: "Penerbitan invoice INV-2026-0009 — BKG-2026-010", source: "AUTO_INVOICE", lines: [
      { a: "1-1300", n: "Piutang Jamaah", d: 114000000, k: 0 }, { a: "4-4100", n: "Pendapatan Paket", d: 0, k: 114000000 } ] },
    { no: "JRN-2026-0017", date: "2026-12-15", memo: "Penerimaan terekonsiliasi RCP-2026-0009 — INV-2026-0009", source: "AUTO_RECEIPT", lines: [
      { a: "1-1000", n: "Kas & Bank", d: 114000000, k: 0 }, { a: "1-1300", n: "Piutang Jamaah", d: 0, k: 114000000 } ] },
    { no: "JRN-2026-0018", date: "2026-12-15", memo: "Akrual komisi tingkatan KMS-2026-0002 — Agen Nur Filrah Gold 2,5% (BKG-2026-010)", source: "AUTO_COMMISSION", lines: [
      { a: "5-5200", n: "Beban Komisi Agen", d: 2850000, k: 0 }, { a: "2-2200", n: "Utang Komisi Agen", d: 0, k: 2850000 } ] },
  ],

  notifications: [
    { id: 1, role: "FINANCE", title: "Eksepsi rekonsiliasi RCP-2026-0007", body: "Penerimaan gateway Rp10.000.000 tidak cocok dengan mutasi bank — perlu pemeriksaan manual.", severity: "danger", date: "2026-12-16 10:56", read: false },
    { id: 2, role: "DIREKTUR", title: "Permintaan persetujuan refund RFD-2026-0001", body: "Refund penuh Rp28.500.000 atas RCP-2026-0006 (pembatalan paket) menunggu persetujuan Direktur (L1).", severity: "warning", date: "2026-12-17 14:21", read: false },
    { id: 3, role: "FINANCE", title: "Refund RFD-2026-0002 disetujui Direktur (L1)", body: "Refund parsial Rp20.000.000 (cicilan 1/2) atas RCP-2026-0004 disetujui L1 — lanjutkan persetujuan L2 lalu proses dana.", severity: "info", date: "2026-12-18 09:11", read: false },
    { id: 4, role: "FINANCE", title: "Invoice INV-2026-0005 jatuh tempo", body: "Invoice Rp52.000.000 (BKG-2026-005) melewati jatuh tempo 15 Des 2026 dan belum lunas.", severity: "warning", date: "2026-12-16 08:00", read: false },
    { id: 5, role: "KEPATUHAN", title: "Izin PIHK jatuh tempo 28 hari", body: "K-118/DEMO/2023 berakhir 15 Jan 2027 — segera ajukan perpanjangan.", severity: "warning", date: "2026-12-16 11:22", read: false },
    { id: 6, role: "OPERASIONAL", title: "Readiness UMR-0101: perlengkapan 30/37", body: "7 set koper & seragam belum tersedia — jadwal distribusi ulang perlu ditetapkan.", severity: "warning", date: "2026-12-17 15:36", read: false },
    { id: 7, role: null, title: "Manasik akbar 28 Desember 2026", body: "Seluruh tim dibekali materi manasik terbaru di Pusat Manasik (simulasi).", severity: "info", date: "2026-12-17 09:00", read: false },
    { id: 8, role: "DIREKTUR", title: "Ringkasan mingguan (demo)", body: "Penerimaan terekonsiliasi Rp436,5 jt · 11 booking · 1 eksepsi rekonsiliasi terbuka.", severity: "info", date: "2026-12-18 07:30", read: true },
  ],

  audit: [
    { id: 1, actor: "Bayu Prasetyo", role: "SALES", action: "LEAD_CREATED", subj: "Lead", ref: "Rizki Pratama", sum: "Lead baru: Rizki Pratama (Instagram)", date: "2026-12-14 09:15" },
    { id: 2, actor: "Bayu Prasetyo", role: "SALES", action: "BOOKING_CREATED", subj: "Booking", ref: "BKG-2026-001", sum: "Booking dibuat (2 jamaah, UMR-0101)", date: "2026-11-25 11:30" },
    { id: 3, actor: "Ahmad Fauzi", role: "OPERASIONAL", action: "DOCUMENT_VERIFIED", subj: "Dokumen", ref: "paspor", sum: "Paspor Nurhayati Simatupang terverifikasi", date: "2026-11-26 13:45" },
    { id: 4, actor: "Rina Marlina", role: "FINANCE", action: "INVOICE_ISSUED", subj: "Invoice", ref: "INV-2026-0001", sum: "Invoice diterbitkan Rp57.000.000", date: "2026-11-28 08:20" },
    { id: 5, actor: "Rina Marlina", role: "FINANCE", action: "PAYMENT_RECONCILED", subj: "Receipt", ref: "RCP-2026-0001", sum: "Rekonsiliasi cocok dengan mutasi bank", date: "2026-11-29 15:10" },
    { id: 6, actor: "Rina Marlina", role: "FINANCE", action: "COMMISSION_ACCRUED", subj: "Commission", ref: "KMS-2026-0001", sum: "Akrual komisi untuk Agen Cahaya Madinah — basis Rp80.000.000, komisi Rp2.000.000", date: "2026-12-09 16:05" },
    { id: 7, actor: "Rina Marlina", role: "FINANCE", action: "REFUND_REQUESTED", subj: "Refund", ref: "RFD-2026-0001", sum: "Refund penuh diajukan atas receipt RCP-2026-0006 — Rp28.500.000 (pembatalan paket)", date: "2026-12-17 14:21" },
    { id: 8, actor: "Hj. Suryadi Wibowo", role: "DIREKTUR", action: "REFUND_APPROVED_L1", subj: "Refund", ref: "RFD-2026-0002", sum: "Refund parsial RFD-2026-0002 disetujui Level 1 (Direktur) — Rp20.000.000 cicilan 1/2", date: "2026-12-18 09:10" },
    { id: 9, actor: "Rina Marlina", role: "FINANCE", action: "COMMISSION_ACCRUED", subj: "Commission", ref: "KMS-2026-0002", sum: "Akrual komisi tingkatan Gold 2,5% untuk Agen Nur Filrah — basis Rp114.000.000", date: "2026-12-15 11:30" },
    { id: 10, actor: "Dra. Halimah Zahra", role: "KEPATUHAN", action: "LICENSE_REVIEWED", subj: "License", ref: "K-118/DEMO/2023", sum: "Izin PIHK mendekati jatuh tempo (28 hari)", date: "2026-12-16 11:20" },
    { id: 11, actor: "Ahmad Fauzi", role: "OPERASIONAL", action: "READINESS_UPDATED", subj: "Departure", ref: "UMR-0101", sum: "Readiness diperbarui — perlengkapan 30/37", date: "2026-12-17 15:35" },
    { id: 12, actor: "Hj. Suryadi Wibowo", role: "DIREKTUR", action: "DEMO_LOGIN", subj: "Session", ref: "-", sum: "Login demo mode (data sintetis)", date: "2026-12-18 08:00" },
  ],

  outbox: [
    { id: 1, agg: "Booking", ref: "BKG-2026-001", type: "BookingReserved", status: "delivered", date: "2026-11-25 11:31" },
    { id: 2, agg: "Invoice", ref: "INV-2026-0001", type: "InvoiceIssued", status: "delivered", date: "2026-11-28 08:21" },
    { id: 3, agg: "Receipt", ref: "RCP-2026-0003", type: "PaymentRecorded", status: "pending", date: "2026-12-14 09:00" },
    { id: 4, agg: "Commission", ref: "KMS-2026-0001", type: "CommissionAccrued", status: "delivered", date: "2026-12-09 16:06" },
    { id: 5, agg: "Refund", ref: "RFD-2026-0001", type: "RefundRequested", status: "pending", date: "2026-12-17 14:21" },
    { id: 6, agg: "Refund", ref: "RFD-2026-0002", type: "RefundApprovedL1", status: "delivered", date: "2026-12-18 09:11" },
    { id: 7, agg: "Commission", ref: "KMS-2026-0002", type: "CommissionAccrued", status: "delivered", date: "2026-12-15 11:31" },
    { id: 8, agg: "License", ref: "K-118/DEMO/2023", type: "LicenseExpiryWarning", status: "delivered", date: "2026-12-16 11:22" },
  ],

  licenses: [
    { id: 1, org: "Travel Amanah Nusantara (Demo)", type: "Izin Penyelenggaraan Umrah (PPIU)", number: "U-742/DEMO/2024", by: "Kementerian Agama RI (simulasi)", issued: "2024-07-01", expires: "2027-06-30", status: "aktif" },
    { id: 2, org: "Travel Amanah Nusantara (Demo)", type: "Izin Penyelenggaraan Haji Khusus (PIHK)", number: "K-118/DEMO/2023", by: "Kementerian Agama RI (simulasi)", issued: "2023-01-20", expires: "2027-01-15", status: "aktif", warn: "PERINGATAN: jatuh tempo 28 hari — segera ajukan perpanjangan." },
    { id: 3, org: "Travel Amanah Nusantara (Demo)", type: "Sertifikat Standar PSE (PSTE)", number: "005412.PSE.DEMO.2025", by: "Kementerian Komunikasi & Digital (simulasi)", issued: "2025-04-02", expires: "2028-03-31", status: "aktif" },
  ],

  compliance: [
    { id: 1, title: "Laporan berkala Siskopatuh Q4/2026", category: "laporan", due: "2027-01-10", status: "terbuka", owner: "KEPATUHAN" },
    { id: 2, title: "Pembaruan DPA & peta data PDP (UU 27/2022)", category: "privasi", due: "2027-01-31", status: "terbuka", owner: "DIREKTUR" },
    { id: 3, title: "Verifikasi rekening penampungan & asuransi jamaah batch Januari", category: "legal", due: "2027-01-05", status: "terbuka", owner: "FINANCE" },
    { id: 4, title: "Audit internal kepatuhan (trimester 4)", category: "legal", due: null, status: "selesai", owner: "KEPATUHAN" },
    { id: 5, title: "Pembaruan SOP manasik & jalur eskalasi pembimbing", category: "operasional", due: "2027-02-01", status: "terbuka", owner: "OPERASIONAL" },
  ],

  // ===== Batch 4.5 — Engine 5.1: Policy & Compliance Registry (ENTRI DEMO SINTETIS) =====
  policies: [
    { id: 1, code: "POL-2026-001", title: "Ketentuan masa berlaku paspor jamaah untuk keberangkatan umrah (contoh demo)", jurisdiction: "id", issuer: "Penerbit yurisdiksi Indonesia (contoh)", source: "https://contoh-sumber-demo.example/ketentuan-paspor", verified: "2026-11-20", category: "dokumen_jamaah", version: "v1.2", from: "2026-01-01", until: null, review: "2027-02-20", owner: "KEPATUHAN", impact: "Checklist paspor jamaah, peringatan H-60 di halaman keberangkatan, gate dokumen jamaah" },
    { id: 2, code: "POL-2026-002", title: "Kelengkapan dokumen visum & manasik bagi peziarah (contoh demo)", jurisdiction: "sa", issuer: "Penerbit yurisdiksi Arab Saudi (contoh)", source: null, verified: null, category: "dokumen_jamaah", version: "v1.0", from: "2026-06-01", until: null, review: "2027-01-15", owner: "OPERASIONAL", impact: "Gate visa keberangkatan, checklist dokumen, format manifest" },
    { id: 3, code: "POL-2026-003", title: "Dana titipan jamaah wajib terpisah dari kas operasional (contoh demo)", jurisdiction: "id", issuer: "Kebijakan akuntansi internal tenant (contoh)", source: null, verified: null, category: "keuangan", version: "v2.0", from: "2026-03-01", until: null, review: "2026-12-20", owner: "FINANCE", impact: "Struktur jurnal, pemisahan kas, laporan per keberangkatan" },
    { id: 4, code: "POL-2026-004", title: "Basis pemrosesan data pribadi jamaah & retensi dokumen paspor (contoh demo)", jurisdiction: "id", issuer: "Penerbit yurisdiksi Indonesia (contoh)", source: "https://contoh-sumber-demo.example/pdp", verified: "2026-10-05", category: "privasi", version: "v1.1", from: "2025-10-17", until: null, review: "2026-12-10", owner: "KEPATUHAN", impact: "Formulir consent, retensi vault, ekspor data, redaksi sebelum AI" },
    { id: 5, code: "POL-2026-005", title: "Etika pesan massal: consent kanal, frekuensi, dan suppression list (contoh demo)", jurisdiction: "global", issuer: "Kebijakan pemasaran internal tenant (contoh)", source: null, verified: null, category: "pemasaran", version: "v1.0", from: "2026-02-01", until: null, review: "2027-02-01", owner: "SALES", impact: "Template broadcast, suppression list lintas kanal, atribusi kampanye" },
  ],

  // ===== Batch 4.5 — Engine 5.4: Supplier Reliability =====
  suppliers: [
    { id: 1, code: "SUP-001", name: "Hotel Dar Al Eiman Al Safwa (demo)", category: "hotel", contact: "Mohammed A.", phone: "+966 12-555-0101", country: "SA", note: "Allotment 24 kamar per keberangkatan." },
    { id: 2, code: "SUP-002", name: "Transport Safa Line (demo)", category: "transport", contact: "Ahmed K.", phone: "+966 55-555-0102", country: "SA", note: "Bus 45 seat + driver, inklusive BBM." },
    { id: 3, code: "SUP-003", name: "Katering Zahra Foods (demo)", category: "catering", contact: "Bu Siti", phone: "+62 812-555-0103", country: "ID", note: "Diet menu & catering manasik." },
    { id: 4, code: "SUP-004", name: "Handling Nur Muthmainnah (demo)", category: "handling", contact: "Iqbal", phone: "+62 813-555-0104", country: "ID", note: "Handling + mutawwif pendampingan." },
  ],

  supplierOrders: [
    { id: 1, no: "PO-2026-0001", supplierId: 1, depCode: "UMR-0101", desc: "24 kamar Makkah 5 malam", currency: "SAR", amount: 58000, rate: 4200, status: "dikonfirmasi", promised: "2027-01-05", fulfilled: null, evidence: null },
    { id: 2, no: "PO-2026-0002", supplierId: 2, depCode: "UMR-0101", desc: "Bus 45 seat full program", currency: "SAR", amount: 9500, rate: 4200, status: "dipesan", promised: "2027-01-08", fulfilled: null, evidence: null },
    { id: 3, no: "PO-2026-0003", supplierId: 3, depCode: "UMR-0101", desc: "Box meal 37 pax manasik akbar", currency: "IDR", amount: 4250000, rate: 1, status: "terpenuhi", promised: "2026-12-28", fulfilled: "2026-12-27", evidence: "Berita acara penerimaan + foto distribusi (demo)" },
    { id: 4, no: "PO-2026-0004", supplierId: 4, depCode: "UMR-0202", desc: "Handling & mutawwif 24 pax", currency: "USD", amount: 3100, rate: 15800, status: "dipesan", promised: "2027-01-28", fulfilled: null, evidence: null },
    { id: 5, no: "PO-2026-0005", supplierId: 2, depCode: "UMR-0501", desc: "Bus keberangkatan November", currency: "SAR", amount: 9000, rate: 4150, status: "bermasalah", promised: "2026-11-06", fulfilled: null, evidence: null },
    { id: 6, no: "PO-2026-0006", supplierId: 1, depCode: "UMR-0202", desc: "18 kamar Madinah 6 malam", currency: "SAR", amount: 33000, rate: 4200, status: "dikonfirmasi", promised: "2027-01-30", fulfilled: null, evidence: null },
  ],

  // ===== Batch 4.5 — Engine 5.5: Case Management =====
  cases: [
    { id: 1, no: "CASE-2026-0001", type: "dokumen_darurat", title: "3 jamaah BKG-2026-003 belum menyerahkan paspor", priority: "tinggi", status: "ditangani", owner: "OPERASIONAL", opened: "2026-12-16 09:30", resolution: null,
      updates: [
        { by: "Ahmad Fauzi", role: "OPERASIONAL", note: "Kasus dibuka — kontak keluarga via WA resmi.", evidence: "Log WA ke agen (demo)", date: "2026-12-16 09:35" },
        { by: "Ahmad Fauzi", role: "OPERASIONAL", note: "1 paspor diterima; 2 sisanya serah terima Sabtu.", evidence: null, date: "2026-12-17 10:15" },
      ] },
    { id: 2, no: "CASE-2026-0002", type: "dispute_vendor", title: "Bus UMR-0501 terlambat 90 menit dari janji (PO-2026-0005)", priority: "sedang", status: "eskalasi", owner: "DIREKTUR", opened: "2026-11-08 20:10", resolution: null,
      updates: [
        { by: "Dra. Halimah Zahra", role: "KEPATUHAN", note: "Dispute dicatat sebagai bukti SLA pemasok.", evidence: "Kuitansi waktu boarding (demo)", date: "2026-11-08 20:20" },
        { by: "Hj. Suryadi Wibowo", role: "DIREKTUR", note: "Eskalasi: tunda pembayaran PO berikutnya sampai nota resmi.", evidence: null, date: "2026-11-10 08:00" },
      ] },
    { id: 3, no: "CASE-2026-0003", type: "komplain", title: "Rooming list tidak sesuai permintaan bertetangga (BKG-2026-005)", priority: "rendah", status: "selesai", owner: "OPERASIONAL", opened: "2026-12-10 11:00", resolution: "Rooming list direvisi; konfirmasi tertulis dikirim ke jamaah (demo).",
      updates: [
        { by: "Ahmad Fauzi", role: "OPERASIONAL", note: "Permintaan jamaah dicatat lalu dipenuhi hotel.", evidence: null, date: "2026-12-10 13:30" },
        { by: "Ahmad Fauzi", role: "OPERASIONAL", note: "Rooming direvisi dan dikonfirmasi.", evidence: null, date: "2026-12-11 09:00" },
      ] },
  ],

  // ===== Batch 5 — Penyempurnaan benchmark (config, onboarding, inventaris, manifest, bagasi, survei, sop, broadcast) =====
  configItems: [
    { id: 1, key: "kurs_usd_idr", value: "15800", valueType: "int", version: 1, effectiveFrom: "2026-12-01", note: "Bawaan awal tenant", by: "Hj. Suryadi Wibowo" },
    { id: 2, key: "kurs_sar_idr", value: "4200", valueType: "int", version: 1, effectiveFrom: "2026-12-01", note: "Bawaan awal tenant", by: "Hj. Suryadi Wibowo" },
    { id: 3, key: "kurs_sar_idr", value: "4250", valueType: "int", version: 2, effectiveFrom: "2027-01-01", note: "Kurs budget 2027 — versi lama tetap", by: "Rina Marlina" },
    { id: 4, key: "pengingat_izin_hari", value: "14", valueType: "int", version: 1, effectiveFrom: "2026-12-01", note: null, by: "Dra. Halimah Zahra" },
    { id: 5, key: "batas_anomali_pembayaran", value: "7", valueType: "int", version: 1, effectiveFrom: "2026-12-01", note: null, by: "Rina Marlina" },
  ],
  onboarding: [
    { step: 1, code: "ONB-01", title: "Lengkapi profil tenant & slug katalog", done: true, by: "Hj. Suryadi Wibowo" },
    { step: 2, code: "ONB-02", title: "Daftarkan izin usaha (PIHK/SIPOU)", done: true, by: "Dra. Halimah Zahra" },
    { step: 3, code: "ONB-03", title: "Atur konfigurasi kurs & cutoff", done: true, by: "Rina Marlina" },
    { step: 4, code: "ONB-04", title: "Muat katalog paket & jadwal", done: true, by: "Ahmad Fauzi" },
    { step: 5, code: "ONB-05", title: "Aktifkan jaringan agen & tingkat komisi", done: false, by: null },
    { step: 6, code: "ONB-06", title: "Pelatihan tim: gate & rekonsiliasi", done: false, by: null },
  ],
  inventory: [
    { id: 1, sku: "KOPER-25", name: "Koper 25 kg MHUTU (demo)", unit: "pcs", qty: 35, reorder: 10, cost: 850000, moves: [ { kind: "PEMBELIAN", qty: 40, bal: 40, date: "2026-12-05" }, { kind: "PENGELUARAN", qty: -5, bal: 35, date: "2026-12-10" } ] },
    { id: 2, sku: "SERAGAM-M", name: "Seragam jamaah ukuran M", unit: "pcs", qty: 42, reorder: 12, cost: 320000, moves: [ { kind: "PEMBELIAN", qty: 45, bal: 45, date: "2026-12-05" }, { kind: "PENGELUARAN", qty: -3, bal: 42, date: "2026-12-11" } ] },
    { id: 3, sku: "KIT-DOA", name: "Set tasbih + buku doa", unit: "set", qty: 60, reorder: 15, cost: 85000, moves: [ { kind: "PEMBELIAN", qty: 60, bal: 60, date: "2026-12-05" } ] },
    { id: 4, sku: "BUKU-MANASIK", name: "Buku manasik revisi 2026", unit: "pcs", qty: 1, reorder: 60, cost: 45000, moves: [ { kind: "PEMBELIAN", qty: 50, bal: 50, date: "2026-12-06" }, { kind: "PENGELUARAN", qty: -49, bal: 1, date: "2026-11-01" } ] },
  ],
  kitRequirements: [
    { depCode: "UMR-0101", sku: "KOPER-25", per: 1 }, { depCode: "UMR-0101", sku: "SERAGAM-M", per: 1 },
    { depCode: "UMR-0101", sku: "KIT-DOA", per: 1 }, { depCode: "UMR-0101", sku: "BUKU-MANASIK", per: 1 },
  ],
  manifest: {
    depCode: "UMR-0101", version: 1, checksum: "aac4420fe6ca1ebd9a0e7a1b8f6d5c3e2b1a4f8e7d6c5b4a3f2e1d0c9b8a7f6e", generatedBy: "Ahmad Fauzi (OPERASIONAL)", generatedAt: "2026-12-17 16:40",
    rows: [
      { no: 1, booking: "BKG-2026-001", name: "Nurhayati Simatupang", gender: "P", passport: "X1\u2022\u2022\u2022\u20224729", doc: "6/6" },
      { no: 2, booking: "BKG-2026-001", name: "Suherman", gender: "L", passport: "X2\u2022\u2022\u2022\u20228831", doc: "5/6" },
      { no: 3, booking: "BKG-2026-002", name: "Abdullah Syafiq", gender: "L", passport: "A1\u2022\u2022\u2022\u20225562", doc: "5/6" },
      { no: 4, booking: "BKG-2026-002", name: "Maryam Ulfa", gender: "P", passport: "A1\u2022\u2022\u2022\u20229044", doc: "6/6" },
    ],
    conflicts: [
      { code: "C2", row: 2, detail: "Suherman: dokumen terverifikasi 5/6" },
      { code: "C2", row: 3, detail: "Abdullah Syafiq: dokumen terverifikasi 5/6" },
    ],
  },
  bagTags: [
    { code: "BAG-UMR-0501-01", pilgrim: "Karno Widodo", status: "diserahterima", scans: 3 },
    { code: "BAG-UMR-0501-02", pilgrim: "Fatimah Zahra", status: "diserahterima", scans: 3 },
    { code: "BAG-UMR-0501-03", pilgrim: "Bagus Prakoso", status: "diserahterima", scans: 3 },
    { code: "BAG-UMR-0101-01", pilgrim: "Nurhayati Simatupang", status: "di_scan_masuk", scans: 1 },
  ],
  surveys: [
    { id: 1, dep: "UMR-0501", name: "Hj. Siti Aminah", akomodasi: 4, pemandu: 5, transportasi: 3, konsumsi: 4, keseluruhan: 4, comment: "Hotel bagus, bus sering molor." },
    { id: 2, dep: "UMR-0501", name: "Karno Widodo", akomodasi: 5, pemandu: 5, transportasi: 3, konsumsi: 5, keseluruhan: 5, comment: "Muthawwif sangat membantu." },
    { id: 3, dep: "UMR-0501", name: "Fatimah Zahra", akomodasi: 4, pemandu: 4, transportasi: 4, konsumsi: 4, keseluruhan: 4, comment: null },
    { id: 4, dep: "UMR-0501", name: "Bagus Prakoso", akomodasi: 4, pemandu: 5, transportasi: 3, konsumsi: 3, keseluruhan: 4, comment: "Konsumsi Madinah bisa lebih variatif." },
    { id: 5, dep: "UMR-0501", name: "Ratna Juwita", akomodasi: 5, pemandu: 4, transportasi: 4, konsumsi: 4, keseluruhan: 5, comment: null },
  ],
  sops: [
    { id: 1, code: "SOP-DEP-01", title: "Prosedur gate keberangkatan H-7", version: "v1.0", status: "dicabut", effectiveFrom: "2026-08-01", supersededBy: "SOP-DEP-01@v2.0" },
    { id: 2, code: "SOP-DEP-01", title: "Prosedur gate keberangkatan H-7 (hard gate)", version: "v2.0", status: "efektif", effectiveFrom: "2026-12-01", supersededBy: null },
    { id: 3, code: "SOP-FIN-02", title: "Rekonsiliasi penerimaan harian", version: "v1.0", status: "efektif", effectiveFrom: "2026-10-01", supersededBy: null },
    { id: 4, code: "SOP-FIN-02", title: "Rekonsiliasi + fee kanal", version: "v1.1", status: "draft", effectiveFrom: null, supersededBy: null },
  ],
};
