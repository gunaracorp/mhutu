// Seed MHUTU demo — seluruh data SINTETIS, tidak ada data jamaah sungguhan.
import { PrismaClient } from "@prisma/client";
import { createHash, randomUUID } from "crypto";
import { mkdirSync, writeFileSync } from "fs";
import path from "path";

const db = new PrismaClient();

const D = (s) => new Date(s); // helper tanggal ISO
const M = (juta) => juta * 1_000_000; // rupiah integer

async function main() {
  // Batch 5 — hapus tabel baru (children first, FK-safe)
  // ===== Batch 7 — rooming/bus/struktur (hapus dulu: FK ke booking_pilgrims & agents) =====
  await db.roomAssignment.deleteMany();
  await db.busAssignment.deleteMany();
  await db.commissionChangeRequest.deleteMany(); // FIX BUG re-seed: usulan struktur Batch 8 ber-FK ke agents & user — dibuat suite verifikasi
  await db.commissionStructure.deleteMany();
  // Batch 9 — CRM/ERP full power (hapus children dulu, FK-safe)
  await db.supplierPayment.deleteMany();
  await db.supplierInvoiceLine.deleteMany();
  await db.supplierInvoice.deleteMany();
  await db.goodsReceiptLine.deleteMany();
  await db.goodsReceipt.deleteMany();
  await db.supplierOrderLine.deleteMany();
  await db.stockOpnameLine.deleteMany();
  await db.stockOpname.deleteMany();
  await db.payrollItem.deleteMany();
  await db.payrollRun.deleteMany();
  await db.jobCandidate.deleteMany();
  await db.leaveRequest.deleteMany();
  await db.attendanceRecord.deleteMany();
  await db.employee.deleteMany();
  await db.crmActivity.deleteMany();
  await db.annualPlanTarget.deleteMany();
  await db.annualPlanLens.deleteMany();
  await db.annualPlan.deleteMany();
  await db.fixedAsset.deleteMany();
  await db.depreciationRun.deleteMany();
  await db.bagScan.deleteMany();
  await db.stockMovement.deleteMany();
  await db.warehouse.deleteMany(); // setelah stockMovement dihapus (FK stock_movements.warehouse_id)
  await db.kitRequirement.deleteMany();
  await db.manifestVersion.deleteMany();
  await db.surveyResponse.deleteMany();
  await db.bagTag.deleteMany();
  await db.inventoryItem.deleteMany();
  await db.revaluationRun.deleteMany();
  await db.fxRate.deleteMany();
  await db.feeSchedule.deleteMany();
  await db.anomalyFlag.deleteMany();
  await db.broadcastMessage.deleteMany();
  await db.onboardingTask.deleteMany();
  await db.sopDocument.deleteMany();
  await db.actionDraft.deleteMany();
  await db.configItem.deleteMany();
  await db.caseUpdate.deleteMany();
  await db.caseFile.deleteMany();
  await db.supplierOrder.deleteMany();
  await db.supplier.deleteMany();
  await db.policyItem.deleteMany();
  await db.commissionTier.deleteMany();
  await db.commission.deleteMany();
  await db.refund.deleteMany();
  // Batch 10 — SaaS tenant ops & retensi (hapus children dulu, FK-safe)
  await db.retentionRun.deleteMany();
  await db.tenantSubscription.deleteMany();
  await db.subscriptionPlan.deleteMany();
  await db.auditEvent.deleteMany();
  await db.outboxEvent.deleteMany();
  await db.notification.deleteMany();
  await db.vaultFile.deleteMany();
  await db.journalLine.deleteMany();
  await db.journalEntry.deleteMany();
  await db.allocation.deleteMany();
  await db.receipt.deleteMany();
  await db.invoiceLine.deleteMany();
  await db.invoice.deleteMany();
  await db.bookingPilgrim.deleteMany();
  await db.booking.deleteMany();
  await db.readinessCheck.deleteMany();
  await db.departure.deleteMany();
  await db.package.deleteMany();
  await db.lead.deleteMany(); // leads kini FK-merujuk agents (Batch 9 referral) — hapus sebelum agents
  await db.agent.deleteMany();
  await db.consent.deleteMany();
  await db.documentItem.deleteMany();
  await db.pilgrim.deleteMany();
  await db.complianceItem.deleteMany();
  await db.portalOtp.deleteMany(); // FIX BUG re-seed: OTP portal ber-FK ke tenant — dibuat suite HTTP verifikasi
  // Batch 11 — keamanan kredensial & arsip audit (children dulu, FK-safe)
  await db.mfaBackupCode.deleteMany();
  await db.passwordHistory.deleteMany();
  await db.auditArchive.deleteMany();
  await db.license.deleteMany();
  await db.user.deleteMany();
  await db.tenant.deleteMany();

  const tenant = await db.tenant.create({
    data: {
      name: "Travel Amanah Nusantara (Demo)",
      slug: "amanah-demo",
      status: "active",
    },
  });

  const users = await Promise.all([
    { name: "Hj. Suryadi Wibowo", email: "direktur@demo.mhutu.id", role: "DIREKTUR" },
    { name: "Rina Marlina", email: "finance@demo.mhutu.id", role: "FINANCE" },
    { name: "Bayu Prasetyo", email: "sales@demo.mhutu.id", role: "SALES" },
    { name: "Ahmad Fauzi", email: "ops@demo.mhutu.id", role: "OPERASIONAL" },
    { name: "Dra. Halimah Zahra", email: "compliance@demo.mhutu.id", role: "KEPATUHAN" },
  ].map((u) => db.user.create({ data: { ...u, tenantId: tenant.id } })));
  const [direktur, finance, sales, ops, kepatuhan] = users;

  // Batch 11 (P23) — sandi demo scrypt + salt per-user (TIDAK plaintext).
  // Mirror hashKataSandi() src/lib/mfa.ts — sandi asli hanya ditampilkan di /masuk (demo).
  const { scryptSync, randomBytes } = await import("crypto");
  const hashSandi = (sandi, salt) => scryptSync(sandi, `mhutu-sandi|${salt}`, 32).toString("hex");
  const SANDI_DEMO = {
    DIREKTUR: "Direktur#2026",
    FINANCE: "Finance#2026",
    SALES: "Sales#2026",
    OPERASIONAL: "Operasional#2026",
    KEPATUHAN: "Kepatuhan#2026",
  };
  for (const u of users) {
    const salt = randomBytes(16).toString("hex");
    await db.user.update({ where: { id: u.id }, data: {
      passwordHash: hashSandi(SANDI_DEMO[u.role], salt),
      passwordSalt: salt,
      passwordAlgo: "scrypt",
      passwordUpdatedAt: new Date(),
      mustChangePassword: false,
    } });
  }

  const agents = await Promise.all([
    db.agent.create({ data: { tenantId: tenant.id, code: "AG-001", displayName: "Agen Cahaya Madinah", phone: "+62 812-3300-1101", commissionMode: "rate_bps", commissionRateBps: 250, annualTargetAmount: M(500), taxBps: 200 } }),
    db.agent.create({ data: { tenantId: tenant.id, code: "AG-002", displayName: "Mitra Safwa Travel", phone: "+62 813-4400-2202", commissionMode: "fixed", commissionFixedAmount: M(0.5), annualTargetAmount: M(200), taxBps: 200 } }),
    db.agent.create({ data: { tenantId: tenant.id, code: "AG-003", displayName: "Agen Batu Hijau", phone: "+62 811-5500-3303", commissionMode: "rate_bps", commissionRateBps: 150, annualTargetAmount: M(150), taxBps: 0 } }),
  ]);
  // Batch 4: agen dengan mode TIERED — tingkatan mengikuti kumulatif penjualan terekonsiliasi tahun berjalan
  const agentTiered = await db.agent.create({ data: { tenantId: tenant.id, code: "AG-004", displayName: "Agen Nur Filrah", phone: "+62 812-6600-4404", commissionMode: "tiered", annualTargetAmount: M(300), taxBps: 200 } });

  // Batch 7 — NPWP/NIK agen untuk rekap SPT Masa PPh 23 (ADR-032, format umum). AG-004 sengaja kosong → demo "belum diisi".
  await db.agent.update({ where: { id: agents[0].id }, data: { npwp: "01.234.567.8-901.000" } });
  await db.agent.update({ where: { id: agents[1].id }, data: { npwp: "02.345.678.9-012.000" } });
  await db.agent.update({ where: { id: agents[2].id }, data: { npwp: "12.345.678.9-034.567" } });

  // Batch 4 (ADR-012): tingkatan komisi tingkat tenant (agentId null) — Silver/Gold/Platinum
  await db.commissionTier.createMany({ data: [
    { tenantId: tenant.id, agentId: null, name: "Silver", minBasisAmount: 0, rateBps: 150, active: true },
    { tenantId: tenant.id, agentId: null, name: "Gold", minBasisAmount: M(100), rateBps: 250, active: true },
    { tenantId: tenant.id, agentId: null, name: "Platinum", minBasisAmount: M(300), rateBps: 350, active: true },
  ]});

  const packages = await Promise.all([
    db.package.create({ data: { tenantId: tenant.id, code: "PKG-UMR-009", name: "Umrah Reguler 9 Hari", type: "umrah", description: "Makkah 5 malam + Madinah 4 malam, hotel bintang 4, naik Garuda.", durationDays: 9, publishedPriceAmount: M(28.5) } }),
    db.package.create({ data: { tenantId: tenant.id, code: "PKG-UMR-T12", name: "Umrah Plus Turki 12 Hari", type: "umrah_plus", description: "Makkah-Madinah + Istanbul & Bursa, program wisata halal.", durationDays: 12, publishedPriceAmount: M(36.9) } }),
    db.package.create({ data: { tenantId: tenant.id, code: "PKG-UMR-VIP", name: "Umrah VIP Private 7 Hari", type: "umrah_vip", description: "Hotel dekat Masjidil Haram, kendaraan private, pendamping khusus.", durationDays: 7, publishedPriceAmount: M(52) } }),
    db.package.create({ data: { tenantId: tenant.id, code: "PKG-HK-040", name: "Haji Khusus 40 Hari (Simulasi)", type: "haji_khusus", description: "Paket simulasi untuk demonstrasi alur PIHK — bukan penawaran resmi.", durationDays: 40, publishedPriceAmount: M(275) } }),
  ]);

  const deps = await Promise.all([
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[0].id, code: "UMR-0101", departureDate: D("2027-01-12"), returnDate: D("2027-01-20"), capacity: 40, reserved: 37, status: "open", salesCutoffAt: D("2026-12-28") } }),
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[1].id, code: "UMR-T0202", departureDate: D("2027-02-05"), returnDate: D("2027-02-16"), capacity: 30, reserved: 24, status: "open", salesCutoffAt: D("2027-01-10") } }),
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[2].id, code: "UMR-V0203", departureDate: D("2027-02-20"), returnDate: D("2027-02-26"), capacity: 10, reserved: 4, status: "open", salesCutoffAt: D("2027-02-01") } }),
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[3].id, code: "HK-0404", departureDate: D("2027-05-10"), returnDate: D("2027-06-18"), capacity: 25, reserved: 9, status: "open", salesCutoffAt: D("2027-04-01") } }),
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[0].id, code: "UMR-0305", departureDate: D("2027-03-03"), returnDate: D("2027-03-11"), capacity: 40, reserved: 16, status: "open", salesCutoffAt: D("2027-02-15") } }),
    db.departure.create({ data: { tenantId: tenant.id, packageId: packages[0].id, code: "UMR-2611", departureDate: D("2026-11-08"), returnDate: D("2026-11-16"), capacity: 40, reserved: 40, status: "completed" } }),
  ]);

  // Readiness — UMR-0101 (terdekat, penuh peringatan)
  await db.readinessCheck.createMany({
    data: [
      { departureId: deps[0].id, checkCode: "legal_kontrak", label: "Legalitas & kontrak penyelenggaraan", status: "ready", isHardBlocker: true, ownerRole: "KEPATUHAN", notes: "Izin PPIU aktif, kontrak vendor tertandatangani." },
      { departureId: deps[0].id, checkCode: "dokumen_jamaah", label: "Kelengkapan dokumen jamaah", status: "at_risk", ownerRole: "OPERASIONAL", notes: "3 jamaah belum mengajukan paspor (BKG-2026-003)." },
      { departureId: deps[0].id, checkCode: "visa", label: "Proses visa (simulasi)", status: "unknown", ownerRole: "OPERASIONAL", notes: "Batch visa direncanakan H-30." },
      { departureId: deps[0].id, checkCode: "tiket", label: "Konfirmasi tiket & seat maskapai", status: "at_risk", ownerRole: "FINANCE", notes: "Menunggu pelunasan vendor tiket." },
      { departureId: deps[0].id, checkCode: "hotel", label: "Konfirmasi hotel & kamar", status: "ready", ownerRole: "OPERASIONAL", notes: "Makkah: Amjad Al Diyafah 24 kamar; Madinah: Al Madinah Harmony 24 kamar." },
      { departureId: deps[0].id, checkCode: "rooming", label: "Rooming list", status: "at_risk", ownerRole: "OPERASIONAL", notes: "Rooming list baru terisi 28/37." },
      { departureId: deps[0].id, checkCode: "perlengkapan", label: "Perlengkapan & seragam", status: "at_risk", ownerRole: "OPERASIONAL", notes: "Koper & seragam tersedia 30 dari 37 set." },
      { departureId: deps[0].id, checkCode: "manasik", label: "Manasik & briefing", status: "ready", ownerRole: "OPERASIONAL", notes: "Manasik akbar terjadwal 28 Des 2026." },
    ],
  });
  await db.readinessCheck.createMany({
    data: [
      { departureId: deps[1].id, checkCode: "legal_kontrak", label: "Legalitas & kontrak penyelenggaraan", status: "ready", isHardBlocker: true, ownerRole: "KEPATUHAN" },
      { departureId: deps[1].id, checkCode: "dokumen_jamaah", label: "Kelengkapan dokumen jamaah", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[1].id, checkCode: "visa", label: "Proses visa (simulasi)", status: "unknown", ownerRole: "OPERASIONAL", notes: "Menunggu batch pembukaan kuota visa." },
      { departureId: deps[1].id, checkCode: "tiket", label: "Konfirmasi tiket & seat maskapai", status: "ready", ownerRole: "FINANCE" },
      { departureId: deps[1].id, checkCode: "hotel", label: "Konfirmasi hotel & kamar", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[1].id, checkCode: "rooming", label: "Rooming list", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[1].id, checkCode: "perlengkapan", label: "Perlengkapan & seragam", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[1].id, checkCode: "manasik", label: "Manasik & briefing", status: "ready", ownerRole: "OPERASIONAL" },
    ],
  });
  await db.readinessCheck.createMany({
    data: [
      { departureId: deps[2].id, checkCode: "legal_kontrak", label: "Legalitas & kontrak penyelenggaraan", status: "ready", isHardBlocker: true, ownerRole: "KEPATUHAN" },
      { departureId: deps[2].id, checkCode: "dokumen_jamaah", label: "Kelengkapan dokumen jamaah", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[2].id, checkCode: "visa", label: "Proses visa (simulasi)", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[2].id, checkCode: "tiket", label: "Konfirmasi tiket & seat maskapai", status: "ready", ownerRole: "FINANCE" },
      { departureId: deps[2].id, checkCode: "hotel", label: "Konfirmasi hotel & kamar", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[2].id, checkCode: "rooming", label: "Rooming list", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[2].id, checkCode: "perlengkapan", label: "Perlengkapan & seragam", status: "ready", ownerRole: "OPERASIONAL" },
      { departureId: deps[2].id, checkCode: "manasik", label: "Manasik & briefing", status: "ready", ownerRole: "OPERASIONAL" },
    ],
  });

  const leads = await Promise.all([
    { name: "Hendra Gunawan", phone: "+62 812-9000-1121", email: "hendra.g@example.id", source: "WhatsApp", status: "baru", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-20"), notes: "Tanya paket umrah 9 hari, minta brosur." },
    { name: "Siti Aminah", phone: "+62 813-9000-1122", email: "siti.aminah@example.id", source: "Instagram", status: "baru", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-21"), notes: "Datang dari iklan reels, minta harga grup keluarga." },
    { name: "Joko Susilo", phone: "+62 812-9000-1123", email: "joko.s@example.id", source: "Referral", status: "dihubungi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-19"), notes: "Referral dari jamaah batch November 2026." },
    { name: "Fatimah Zahra", phone: "+62 811-9000-1124", email: "fatimah.z@example.id", source: "Pameran", status: "dihubungi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-23"), notes: "Kenal di pameran IHSAN, tertarik Umrah Plus Turki." },
    { name: "Rudi Hartono", phone: "+62 812-9000-1125", email: "rudi.h@example.id", source: "Google", status: "kualifikasi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-22"), notes: "Punya paspor aktif, target keberangkatan Februari." },
    { name: "Keluarga Mahfud Ridwan", phone: "+62 813-9000-1126", email: "mahfud.r@example.id", source: "WhatsApp", status: "kualifikasi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-21"), notes: "4 orang (2 dewasa, 2 anak), minta kamar connecting." },
    { name: "Nurhayati Simatupang", phone: "+62 812-9000-1127", email: "nurhayati.s@example.id", source: "Referral", status: "konversi", assignedUserId: sales.id, notes: "Terdaftar UMR-0101 bersama suami." },
    { name: "Abdullah Syafiq", phone: "+62 811-9000-1128", email: "abdullah.sy@example.id", source: "Referral", status: "konversi", assignedUserId: sales.id, notes: "Terdaftar UMR-0101, pembayaran cicilan." }, // rujukan Hj. Fatimah (jamaah alumni) — source konsisten dengan referredByName (ADR-042)
    { name: "Ratna Dewi", phone: "+62 812-9000-1129", email: "ratna.d@example.id", source: "Referral", status: "hilang", assignedUserId: sales.id, notes: "Memilih penyelenggara lain karena harga (alasan tercatat)." },
    { name: "Taufik Hidayat", phone: "+62 813-9000-1130", email: "taufik.h@example.id", source: "Pameran", status: "baru", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-24"), notes: "Minat haji khusus, minta jadwal konsultasi." },
    { name: "Keluarga Bambang Wijaya", phone: "+62 811-9000-1131", email: "bambang.w@example.id", source: "WhatsApp", status: "dihubungi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-26"), notes: "Rencana umrah 3 keluarga (9 orang)." },
    { name: "Desi Ratnasari", phone: "+62 812-9000-1132", email: "desi.r@example.id", source: "Google", status: "baru", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-27"), notes: "Form website, minta dihubungi jam kantor." },
    { name: "H. Mahmud Yunus", phone: "+62 813-9000-1133", email: "mahmud.y@example.id", source: "Referral", status: "kualifikasi", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-29"), notes: "Umrah tahunan bersama jemaah majelis." },
    { name: "Aisyah Putri", phone: "+62 811-9000-1134", email: "aisyah.p@example.id", source: "Instagram", status: "baru", assignedUserId: sales.id, nextFollowUpAt: D("2026-12-25"), notes: "Belum punya paspor, tanya syarat pembuatan." },
  ].map((l) => db.lead.create({ data: { tenantId: tenant.id, ...l } })));

  const docSet = (over = {}) => ({
    paspor: { docType: "paspor", status: "terverifikasi", notes: null },
    foto_4x6: { docType: "foto_4x6", status: "terverifikasi" },
    ktp: { docType: "ktp", status: "terverifikasi" },
    kartu_vaksin: { docType: "kartu_vaksin", status: "terverifikasi" },
    buku_manasik: { docType: "buku_manasik", status: "diajukan" },
    ...over,
  });

  const pilgrims = [];
  const mkPilgrim = async (data, docs, consents) => {
    const p = await db.pilgrim.create({
      data: {
        tenantId: tenant.id,
        ...data,
        documents: { create: Object.values(docs) },
        consents: { create: consents },
      },
      include: { documents: true },
    });
    pilgrims.push(p);
    return p;
  };

  await mkPilgrim({ fullName: "Nurhayati Simatupang", preferredName: "Bu Nurha", gender: "P", birthDate: D("1975-04-12"), phone: "+62 812-9000-1127", email: "nurhayati.s@example.id", passportMasked: "X1••••4729", passportExpiry: D("2029-03-15"), emergencyContact: "Suherman (suami) +62 812-9000-2001" },
    docSet(), [{ purposeCode: "pemrosesan_data" }, { purposeCode: "pemasaran" }]);
  await mkPilgrim({ fullName: "Suherman", preferredName: "Pak Su", gender: "L", birthDate: D("1972-09-02"), phone: "+62 812-9000-2001", email: "suherman@example.id", passportMasked: "X2••••8831", passportExpiry: D("2028-08-02"), emergencyContact: "Nurhayati (istri) +62 812-9000-1127" },
    docSet({ buku_manasik: { docType: "buku_manasik", status: "terverifikasi" } }), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Abdullah Syafiq", gender: "L", birthDate: D("1988-01-25"), phone: "+62 811-9000-1128", email: "abdullah.sy@example.id", passportMasked: "A1••••5562", passportExpiry: D("2027-02-20"), emergencyContact: "Maryam Ulfa (istri) +62 812-9000-3002" },
    docSet({ buku_manasik: { docType: "buku_manasik", status: "diajukan" } }), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Maryam Ulfa", gender: "P", birthDate: D("1990-07-30"), phone: "+62 812-9000-3002", email: "maryam.ulfa@example.id", passportMasked: "A1••••9044", passportExpiry: D("2029-01-10") },
    docSet(), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Fatimah Azzahra", gender: "P", birthDate: D("1995-11-18"), phone: "+62 813-9000-4001", email: "fatimah.az@example.id", passportMasked: "B2••••1170", passportExpiry: D("2030-06-01") },
    { paspor: { docType: "paspor", status: "terverifikasi" }, foto_4x6: { docType: "foto_4x6", status: "diajukan" }, ktp: { docType: "ktp", status: "terverifikasi" }, kartu_vaksin: { docType: "kartu_vaksin", status: "belum_ada" }, buku_manasik: { docType: "buku_manasik", status: "belum_ada" } },
    [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Muhammad Ridwan", gender: "L", birthDate: D("1993-03-08"), phone: "+62 812-9000-4002", email: "m.ridwan@example.id" },
    { paspor: { docType: "paspor", status: "diajukan", notes: "Paspor baru dalam proses passports" }, foto_4x6: { docType: "foto_4x6", status: "diajukan" }, ktp: { docType: "ktp", status: "terverifikasi" }, kartu_vaksin: { docType: "kartu_vaksin", status: "belum_ada" }, buku_manasik: { docType: "buku_manasik", status: "belum_ada" } },
    [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Khadijah Rahmawati", gender: "P", birthDate: D("1979-12-21"), phone: "+62 811-9000-4003", email: "khadijah.r@example.id", passportMasked: "C3••••2255", passportExpiry: D("2028-11-30") },
    { paspor: { docType: "paspor", status: "terverifikasi" }, foto_4x6: { docType: "foto_4x6", status: "terverifikasi" }, ktp: { docType: "ktp", status: "terverifikasi" }, kartu_vaksin: { docType: "kartu_vaksin", status: "belum_ada" }, buku_manasik: { docType: "buku_manasik", status: "belum_ada" } },
    [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Iwan Setiawan", gender: "L", birthDate: D("1982-05-17"), phone: "+62 812-9000-5001", email: "iwan.s@example.id", passportMasked: "D4••••3366", passportExpiry: D("2029-09-09") },
    docSet({ buku_manasik: { docType: "buku_manasik", status: "terverifikasi" } }), [{ purposeCode: "pemrosesan_data" }, { purposeCode: "pemasaran" }]);
  await mkPilgrim({ fullName: "Lestari Ningrum", gender: "P", birthDate: D("1985-08-09"), phone: "+62 813-9000-5002", email: "lestari.n@example.id", passportMasked: "D4••••4477", passportExpiry: D("2028-04-25") },
    docSet(), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "H. Abdul Karim", gender: "L", birthDate: D("1958-02-14"), phone: "+62 812-9000-5003", email: "abdul.karim@example.id", passportMasked: "E5••••5588", passportExpiry: D("2027-07-19"), emergencyContact: "Iwan Setiawan (anak) +62 812-9000-5001" },
    docSet({ buku_manasik: { docType: "buku_manasik", status: "terverifikasi" } }), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Hajjah Rohmah", gender: "P", birthDate: D("1960-10-06"), phone: "+62 811-9000-5004", email: "hj.rohmah@example.id", passportMasked: "E5••••6699", passportExpiry: D("2027-10-02"), emergencyContact: "Lestari Ningrum (menantu) +62 813-9000-5002" },
    docSet(), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Gilang Ramadhan", gender: "L", birthDate: D("1996-06-27"), phone: "+62 812-9000-6001", email: "gilang.r@example.id", passportMasked: "F6••••7700", passportExpiry: D("2031-02-14") },
    docSet(), [{ purposeCode: "pemrosesan_data" }, { purposeCode: "pemasaran" }]);
  await mkPilgrim({ fullName: "Bagus Prakoso", gender: "L", birthDate: D("1987-09-15"), phone: "+62 813-9000-6002", email: "bagus.p@example.id", passportMasked: "G7••••8811", passportExpiry: D("2029-05-23") },
    { paspor: { docType: "paspor", status: "terverifikasi" }, foto_4x6: { docType: "foto_4x6", status: "belum_ada" }, ktp: { docType: "ktp", status: "terverifikasi" }, kartu_vaksin: { docType: "kartu_vaksin", status: "belum_ada" }, buku_manasik: { docType: "buku_manasik", status: "belum_ada" } },
    [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Dewi Anggraini", gender: "P", birthDate: D("1991-02-03"), phone: "+62 811-9000-6003", email: "dewi.a@example.id" },
    { paspor: { docType: "paspor", status: "diajukan" }, foto_4x6: { docType: "foto_4x6", status: "belum_ada" }, ktp: { docType: "ktp", status: "terverifikasi" }, kartu_vaksin: { docType: "kartu_vaksin", status: "belum_ada" }, buku_manasik: { docType: "buku_manasik", status: "belum_ada" } },
    [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "H. Mursyid Pawiro", gender: "L", birthDate: D("1955-04-29"), phone: "+62 812-9000-6004", email: "mursyid.p@example.id", passportMasked: "H8••••9922", passportExpiry: D("2027-03-11"), emergencyContact: "Siti Badriah (istri) +62 813-9000-6005" },
    docSet({ buku_manasik: { docType: "buku_manasik", status: "terverifikasi" } }), [{ purposeCode: "pemrosesan_data" }]);
  await mkPilgrim({ fullName: "Siti Badriah", gender: "P", birthDate: D("1959-07-11"), phone: "+62 813-9000-6005", email: "siti.b@example.id", passportMasked: "H8••••1033", passportExpiry: D("2027-03-11"), emergencyContact: "H. Mursyid Pawiro (suami) +62 812-9000-6004" },
    docSet(), [{ purposeCode: "pemrosesan_data" }]);

  const pp = (pilgrim, price, type = "dewasa") => ({ pilgrimId: pilgrim.id, passengerType: type, priceAmount: price });

  // ===== Bookings =====
  const b1 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-001", departureId: deps[0].id, leadId: leads[6].id, status: "confirmed", grossAmount: M(57), discountAmount: 0, netAmount: M(57), createdByUserId: sales.id, confirmedAt: D("2026-12-05"), pilgrims: { create: [pp(pilgrims[0], M(28.5)), pp(pilgrims[1], M(28.5))] } } });
  const b2 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-002", departureId: deps[0].id, leadId: leads[7].id, status: "pending_payment", grossAmount: M(57), discountAmount: 0, netAmount: M(57), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[2], M(28.5)), pp(pilgrims[3], M(28.5))] } } });
  const b3 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-003", departureId: deps[0].id, status: "draft", grossAmount: M(85.5), discountAmount: M(2), netAmount: M(83.5), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[4], M(28.5)), pp(pilgrims[5], M(28.5)), pp(pilgrims[6], M(28.5))] } } });
  const b4 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-004", departureId: deps[1].id, agentId: agents[0].id, status: "confirmed", grossAmount: M(147.6), discountAmount: 0, netAmount: M(147.6), createdByUserId: sales.id, confirmedAt: D("2026-12-08"), pilgrims: { create: [pp(pilgrims[7], M(36.9)), pp(pilgrims[8], M(36.9)), pp(pilgrims[9], M(36.9)), pp(pilgrims[10], M(36.9))] } } });
  const b5 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-005", departureId: deps[2].id, status: "pending_payment", grossAmount: M(52), discountAmount: 0, netAmount: M(52), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[11], M(52))] } } });
  const _b6 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-006", departureId: deps[4].id, agentId: agents[1].id, status: "draft", grossAmount: M(57), discountAmount: 0, netAmount: M(57), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[12], M(28.5)), pp(pilgrims[13], M(28.5))] } } });
  const b7 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-007", departureId: deps[4].id, agentId: agents[2].id, status: "pending_payment", grossAmount: M(57), discountAmount: M(1.5), netAmount: M(55.5), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[14], M(28.5)), pp(pilgrims[15], M(28.5))] } } });
  const b8 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-008", departureId: deps[5].id, status: "completed", grossAmount: M(57), discountAmount: 0, netAmount: M(57), createdByUserId: sales.id, confirmedAt: D("2026-10-20"), pilgrims: { create: [pp(pilgrims[0], M(28.5)), pp(pilgrims[1], M(28.5))] } } });
  const b9 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-009", departureId: deps[5].id, status: "completed", grossAmount: M(28.5), discountAmount: 0, netAmount: M(28.5), createdByUserId: sales.id, confirmedAt: D("2026-10-22"), pilgrims: { create: [pp(pilgrims[3], M(28.5))] } } });
  // Batch 4: booking ber-agen TIERED (AG-004) — untuk uji akrual tingkatan saat rekonsiliasi di UI
  const b10 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-010", departureId: deps[1].id, agentId: agentTiered.id, status: "pending_payment", grossAmount: M(73.8), discountAmount: 0, netAmount: M(73.8), createdByUserId: sales.id, pilgrims: { create: [pp(pilgrims[11], M(36.9)), pp(pilgrims[12], M(36.9))] } } });
  // Batch 4: booking terekonsiliasi penuh milik AG-004 (4 jamaah) — sumber akrual komisi tiered KMS-2026-0002
  const b11 = await db.booking.create({ data: { tenantId: tenant.id, code: "BKG-2026-011", departureId: deps[4].id, agentId: agentTiered.id, status: "confirmed", grossAmount: M(114), discountAmount: 0, netAmount: M(114), createdByUserId: sales.id, confirmedAt: D("2026-12-15"), pilgrims: { create: [pp(pilgrims[6], M(28.5)), pp(pilgrims[13], M(28.5)), pp(pilgrims[14], M(28.5)), pp(pilgrims[15], M(28.5))] } } });
  // perbaiki b4 pilgrims price (36.9jt)
  await db.bookingPilgrim.updateMany({ where: { bookingId: b4.id }, data: { priceAmount: M(36.9) } });
  await db.bookingPilgrim.updateMany({ where: { bookingId: b5.id }, data: { priceAmount: M(52) } });
  await db.bookingPilgrim.updateMany({ where: { bookingId: b8.id }, data: { priceAmount: M(28.5) } });
  await db.bookingPilgrim.updateMany({ where: { bookingId: b9.id }, data: { priceAmount: M(28.5) } });

  // ===== Invoices =====
  const mkInvoice = async (booking, number, status, total, opts = {}) =>
    db.invoice.create({ data: {
      tenantId: tenant.id, bookingId: booking.id, number, status,
      subtotalAmount: total, discountAmount: booking.discountAmount, totalAmount: total - booking.discountAmount,
      currency: "IDR",
      dueAt: opts.dueAt ?? null, issuedAt: opts.issuedAt ?? null,
      lines: { create: (opts.lines ?? [{ lineNo: 1, description: `Paket ${booking.code} — ${opts.pilgrims ?? 1} jamaah`, quantity: opts.pilgrims ?? 1, unitPriceAmount: Math.round((total - booking.discountAmount) / Math.max(opts.pilgrims ?? 1, 1)), lineTotalAmount: total - booking.discountAmount }]) },
    } });

  const i1 = await mkInvoice(b1, "INV-2026-0001", "paid", M(57), { issuedAt: D("2026-11-28"), dueAt: D("2026-12-10"), pilgrims: 2 });
  const i2 = await mkInvoice(b2, "INV-2026-0002", "partially_paid", M(57), { issuedAt: D("2026-12-01"), dueAt: D("2026-12-30"), pilgrims: 2 });
  const i4 = await mkInvoice(b4, "INV-2026-0004", "partially_paid", M(147.6), { issuedAt: D("2026-12-02"), dueAt: D("2027-01-05"), pilgrims: 4 });
  const i5 = await mkInvoice(b5, "INV-2026-0005", "overdue", M(52), { issuedAt: D("2026-11-20"), dueAt: D("2026-12-15"), pilgrims: 1 });
  const i7 = await mkInvoice(b7, "INV-2026-0006", "issued", M(55.5), { issuedAt: D("2026-12-10"), dueAt: D("2027-01-20"), pilgrims: 2 });
  const i8 = await mkInvoice(b8, "INV-2026-0007", "paid", M(57), { issuedAt: D("2026-10-15"), dueAt: D("2026-10-30"), pilgrims: 2 });
  const i9 = await mkInvoice(b9, "INV-2026-0008", "paid", M(28.5), { issuedAt: D("2026-10-16"), dueAt: D("2026-10-30"), pilgrims: 1 });
  const i10 = await mkInvoice(b10, "INV-2026-0009", "partially_paid", M(73.8), { issuedAt: D("2026-12-15"), dueAt: D("2027-01-15"), pilgrims: 2 });
  const i11 = await mkInvoice(b11, "INV-2026-0010", "paid", M(114), { issuedAt: D("2026-12-12"), dueAt: D("2026-12-14"), pilgrims: 4 });

  // ===== Receipts + Allocations =====
  const mkReceipt = async (booking, invoice, number, channel, amount, status, receivedAt, opts = {}) =>
    db.receipt.create({ data: {
      tenantId: tenant.id, bookingId: booking.id, invoiceId: invoice?.id ?? null,
      number, channel, amount, currency: "IDR", receivedAt,
      verificationStatus: status, providerRef: opts.ref ?? null, note: opts.note ?? null,
      verifiedAt: status === "reconciled" ? receivedAt : null,
      allocations: invoice ? { create: [{ invoiceId: invoice.id, amount: opts.allocated ?? amount, allocatedAt: receivedAt }] } : undefined,
    } });

  await mkReceipt(b1, i1, "RCP-2026-0001", "transfer_bca", M(30), "reconciled", D("2026-11-29"), { ref: "BCA/FT/20261129/0091" });
  await mkReceipt(b1, i1, "RCP-2026-0002", "va_mandiri", M(27), "reconciled", D("2026-12-04"), { ref: "MDR/VA/95620212" });
  await mkReceipt(b2, i2, "RCP-2026-0003", "transfer_bca", M(30), "pending_reconciliation", D("2026-12-14"), { ref: "BCA/FT/20261214/0310" });
  const r4 = await mkReceipt(b4, i4, "RCP-2026-0004", "va_mandiri", M(80), "reconciled", D("2026-12-09"), { ref: "MDR/VA/95620881" });
  await mkReceipt(b4, i4, "RCP-2026-0007", "gateway", M(10), "exception", D("2026-12-16"), { ref: "GW/XND/78841", note: "Nomor referensi tidak ditemukan pada mutasi bank — perlu cek manual finance." });
  await mkReceipt(b8, i8, "RCP-2026-0005", "transfer_bca", M(57), "reconciled", D("2026-10-18"), { ref: "BCA/FT/20261018/0442" });
  const r6 = await mkReceipt(b9, i9, "RCP-2026-0006", "tunai", M(28.5), "reconciled", D("2026-10-19"), { note: "Diterima kantor cabang, bukti kwitansi No. 452." });
  // Batch 4: receipt booking AG-004 menunggu rekonsiliasi — saat di-reconcile di UI, komisi TIERED lahir (Gold 2,5% dari Rp40 jt)
  await mkReceipt(b10, i10, "RCP-2026-0008", "transfer_bca", M(40), "pending_reconciliation", D("2026-12-17"), { ref: "BCA/FT/20261217/0712" });
  // Batch 4: receipt terekonsiliasi booking AG-004 (b11) — sumber KMS-2026-0002
  const r11 = await mkReceipt(b11, i11, "RCP-2026-0009", "va_mandiri", M(114), "reconciled", D("2026-12-15"), { ref: "MDR/VA/95621002" });

  // ===== Licenses =====
  await db.license.createMany({ data: [
    { tenantId: tenant.id, orgName: "Travel Amanah Nusantara (Demo)", licenseType: "Izin Penyelenggaraan Umrah (PPIU)", licenseNumber: "U-742/DEMO/2024", issuedBy: "Kementerian Agama RI (simulasi)", issuedAt: D("2024-07-01"), expiresAt: D("2027-06-30"), status: "aktif", evidenceNote: "Bukti tersimpan di brankas dokumen (demo)." },
    { tenantId: tenant.id, orgName: "Travel Amanah Nusantara (Demo)", licenseType: "Izin Penyelenggaraan Haji Khusus (PIHK)", licenseNumber: "K-118/DEMO/2023", issuedBy: "Kementerian Agama RI (simulasi)", issuedAt: D("2023-01-20"), expiresAt: D("2027-01-15"), status: "aktif", evidenceNote: "PERINGATAN: jatuh tempo 28 hari — segera ajukan perpanjangan." },
    { tenantId: tenant.id, orgName: "Travel Amanah Nusantara (Demo)", licenseType: "Sertifikat Standar PSE (PSTE)", licenseNumber: "005412.PSE.DEMO.2025", issuedBy: "Kementerian Komunikasi & Digital (simulasi)", issuedAt: D("2025-04-02"), expiresAt: D("2028-03-31"), status: "aktif" },
  ]});

  // ===== Compliance items =====
  await db.complianceItem.createMany({ data: [
    { tenantId: tenant.id, title: "Laporan berkala Siskopatuh Q4/2026", category: "laporan", dueDate: D("2027-01-10"), status: "terbuka", ownerRole: "KEPATUHAN" },
    { tenantId: tenant.id, title: "Pembaruan DPA & peta data PDP (UU 27/2022)", category: "privasi", dueDate: D("2027-01-31"), status: "terbuka", ownerRole: "DIREKTUR" },
    { tenantId: tenant.id, title: "Verifikasi rekening penampungan & asuransi jamaah batch Januari", category: "legal", dueDate: D("2027-01-05"), status: "terbuka", ownerRole: "FINANCE" },
    { tenantId: tenant.id, title: "Audit internal kepatuhan (trimester 4)", category: "legal", status: "selesai", ownerRole: "KEPATUHAN" },
    { tenantId: tenant.id, title: "Pembaruan SOP manasik & jalur eskalasi pembimbing", category: "operasional", dueDate: D("2027-02-01"), status: "terbuka", ownerRole: "OPERASIONAL" },
  ]});

  // ===== Audit events (riwayat sintetis) =====
  const audit = (actorName, actorRole, actionCode, subjectType, subjectId, summary, occurredAt, meta) =>
    ({ tenantId: tenant.id, actorName, actorRole, actionCode, subjectType, subjectId: String(subjectId), summary, occurredAt, meta: meta ? JSON.stringify(meta) : null });
  await db.auditEvent.createMany({ data: [
    audit("Bayu Prasetyo", "SALES", "LEAD_CREATED", "Lead", leads[6].id, "Lead baru: Nurhayati Simatupang (Referral)", D("2026-11-20T09:15:00")),
    audit("Bayu Prasetyo", "SALES", "LEAD_QUALIFIED", "Lead", leads[6].id, "Lead dinilai kualifikasi — paspor & tanggal siap", D("2026-11-22T10:02:00")),
    audit("Bayu Prasetyo", "SALES", "BOOKING_CREATED", "Booking", b1.code, "Booking BKG-2026-001 dibuat (2 jamaah, UMR-0101)", D("2026-11-25T11:30:00")),
    audit("Ahmad Fauzi", "OPERASIONAL", "DOCUMENT_VERIFIED", "DocumentItem", "paspor", "Paspor Nurhayati Simatupang terverifikasi", D("2026-11-26T13:45:00")),
    audit("Rina Marlina", "FINANCE", "INVOICE_ISSUED", "Invoice", i1.number, "Invoice INV-2026-0001 diterbitkan", D("2026-11-28T08:20:00")),
    audit("Rina Marlina", "FINANCE", "PAYMENT_RECORDED", "Receipt", "RCP-2026-0001", "Penerimaan Rp30.000.000 dicatat (transfer BCA)", D("2026-11-29T09:00:00")),
    audit("Rina Marlina", "FINANCE", "PAYMENT_RECONCILED", "Receipt", "RCP-2026-0001", "Rekonsiliasi cocok dengan mutasi bank", D("2026-11-29T15:10:00")),
    audit("Rina Marlina", "FINANCE", "PAYMENT_RECONCILED", "Receipt", "RCP-2026-0002", "Rekonsiliasi VA Mandiri cocok — invoice lunas", D("2026-12-04T16:40:00")),
    audit("Bayu Prasetyo", "SALES", "BOOKING_CONFIRMED", "Booking", b1.code, "Booking BKG-2026-001 dikonfirmasi setelah lunas", D("2026-12-05T09:30:00")),
    audit("Bayu Prasetyo", "SALES", "BOOKING_CREATED", "Booking", b3.code, "Booking BKG-2026-003 dibuat (draft, 3 jamaah)", D("2026-12-12T14:05:00")),
    audit("Rina Marlina", "FINANCE", "PAYMENT_EXCEPTION", "Receipt", "RCP-2026-0007", "Penerimaan gateway Rp10.000.000 berstatus eksepsi — referensi tidak cocok", D("2026-12-16T10:55:00")),
    audit("Dra. Halimah Zahra", "KEPATUHAN", "LICENSE_REVIEWED", "License", "K-118/DEMO/2023", "Izin PIHK mendekati jatuh tempo (28 hari) — tugas perpanjangan dibuat", D("2026-12-16T11:20:00")),
    audit("Ahmad Fauzi", "OPERASIONAL", "READINESS_UPDATED", "Departure", deps[0].code, "Readiness UMR-0101 diperbarui — perlengkapan 30/37", D("2026-12-17T15:35:00")),
    audit("Hj. Suryadi Wibowo", "DIREKTUR", "DEMO_LOGIN", "Session", "-", "Login demo mode (data sintetis)", D("2026-12-18T08:00:00")),
  ]});

  // ===== Outbox events =====
  await db.outboxEvent.createMany({ data: [
    { tenantId: tenant.id, aggregateType: "Lead", aggregateId: String(leads[6].id), eventType: "LeadCreated", payload: JSON.stringify({ leadId: leads[6].id, source: "Referral" }), status: "delivered", processedAt: D("2026-11-20T09:16:00"), availableAt: D("2026-11-20T09:15:00") },
    { tenantId: tenant.id, aggregateType: "Booking", aggregateId: b1.code, eventType: "BookingReserved", payload: JSON.stringify({ bookingId: b1.code, seats: 2, departure: deps[0].code }), status: "delivered", processedAt: D("2026-11-25T11:31:00"), availableAt: D("2026-11-25T11:30:00") },
    { tenantId: tenant.id, aggregateType: "Invoice", aggregateId: i1.number, eventType: "InvoiceIssued", payload: JSON.stringify({ invoiceId: i1.number, total: M(57) }), status: "delivered", processedAt: D("2026-11-28T08:21:00"), availableAt: D("2026-11-28T08:20:00") },
    { tenantId: tenant.id, aggregateType: "Booking", aggregateId: b1.code, eventType: "BookingConfirmed", payload: JSON.stringify({ bookingId: b1.code }), status: "delivered", processedAt: D("2026-12-05T09:31:00"), availableAt: D("2026-12-05T09:30:00") },
    { tenantId: tenant.id, aggregateType: "Receipt", aggregateId: "RCP-2026-0003", eventType: "PaymentRecorded", payload: JSON.stringify({ receipt: "RCP-2026-0003", amount: M(30) }), status: "pending", availableAt: D("2026-12-14T09:00:00") },
    { tenantId: tenant.id, aggregateType: "Receipt", aggregateId: "RCP-2026-0007", eventType: "PaymentExceptionRaised", payload: JSON.stringify({ receipt: "RCP-2026-0007", reason: "reference_mismatch" }), status: "pending", availableAt: D("2026-12-16T10:56:00") },
    { tenantId: tenant.id, aggregateType: "Departure", aggregateId: deps[0].code, eventType: "DepartureReadinessChanged", payload: JSON.stringify({ departure: deps[0].code, changed: ["perlengkapan"] }), status: "processing", availableAt: D("2026-12-17T15:36:00") },
    { tenantId: tenant.id, aggregateType: "License", aggregateId: "K-118/DEMO/2023", eventType: "LicenseExpiryWarning", payload: JSON.stringify({ daysLeft: 28, license: "K-118/DEMO/2023" }), status: "delivered", processedAt: D("2026-12-16T11:22:00"), availableAt: D("2026-12-16T11:21:00") },
  ]});

  // ===== Batch 2: Jurnal double-entry (selaras posting otomatis di actions) =====
  const A = {
    kas: { kode: "1-1000", nama: "Kas & Bank" },
    piutang: { kode: "1-1300", nama: "Piutang Jamaah" },
    utang: { kode: "2-2100", nama: "Utang Pemasok" },
    utangKomisi: { kode: "2-2200", nama: "Utang Komisi Agen" },
    utangPajak: { kode: "2-2300", nama: "Utang Pajak PPh 23" },
    ekuitas: { kode: "3-3100", nama: "Ekuitas Pemilik" },
    pendapatan: { kode: "4-4100", nama: "Pendapatan Paket" },
    beban: { kode: "5-5100", nama: "Beban Operasional" },
    bebanKomisi: { kode: "5-5200", nama: "Beban Komisi Agen" },
  };
  const L = (akun, debit = 0, credit = 0) => ({ accountCode: akun.kode, accountName: akun.nama, debit, credit });
  let jrn = 0;
  const jurnal = (entryDate, memo, source, refType, refId, lines) =>
    db.journalEntry.create({ data: {
      tenantId: tenant.id,
      number: `JRN-2026-${String(++jrn).padStart(4, "0")}`,
      entryDate, memo, source,
      refType: refType ?? null, refId: refId ?? null,
      status: "posted",
      lines: { create: lines },
    } });

  await jurnal(D("2026-10-01"), "Saldo awal demo: kas, ekuitas & utang pemasok", "OPENING", null, null,
    [L(A.kas, M(125), 0), L(A.ekuitas, 0, M(100)), L(A.utang, 0, M(25))]);
  await jurnal(D("2026-10-15"), `Penerbitan invoice ${i8.number} — ${b8.code}`, "AUTO_INVOICE", "Invoice", i8.number,
    [L(A.piutang, M(57), 0), L(A.pendapatan, 0, M(57))]);
  await jurnal(D("2026-10-16"), `Penerbitan invoice ${i9.number} — ${b9.code}`, "AUTO_INVOICE", "Invoice", i9.number,
    [L(A.piutang, M(28.5), 0), L(A.pendapatan, 0, M(28.5))]);
  await jurnal(D("2026-11-20"), `Penerbitan invoice ${i5.number} — ${b5.code}`, "AUTO_INVOICE", "Invoice", i5.number,
    [L(A.piutang, M(52), 0), L(A.pendapatan, 0, M(52))]);
  await jurnal(D("2026-11-28"), `Penerbitan invoice ${i1.number} — ${b1.code}`, "AUTO_INVOICE", "Invoice", i1.number,
    [L(A.piutang, M(57), 0), L(A.pendapatan, 0, M(57))]);
  await jurnal(D("2026-12-01"), `Penerbitan invoice ${i2.number} — ${b2.code}`, "AUTO_INVOICE", "Invoice", i2.number,
    [L(A.piutang, M(57), 0), L(A.pendapatan, 0, M(57))]);
  await jurnal(D("2026-12-02"), `Penerbitan invoice ${i4.number} — ${b4.code}`, "AUTO_INVOICE", "Invoice", i4.number,
    [L(A.piutang, M(147.6), 0), L(A.pendapatan, 0, M(147.6))]);
  await jurnal(D("2026-12-10"), `Penerbitan invoice ${i7.number} — ${b7.code}`, "AUTO_INVOICE", "Invoice", i7.number,
    [L(A.piutang, M(55.5), 0), L(A.pendapatan, 0, M(55.5))]);
  await jurnal(D("2026-10-18"), "Penerimaan terekonsiliasi RCP-2026-0005 — INV-2026-0007", "AUTO_RECEIPT", "Receipt", "RCP-2026-0005",
    [L(A.kas, M(57), 0), L(A.piutang, 0, M(57))]);
  await jurnal(D("2026-10-19"), "Penerimaan terekonsiliasi RCP-2026-0006 — INV-2026-0008", "AUTO_RECEIPT", "Receipt", "RCP-2026-0006",
    [L(A.kas, M(28.5), 0), L(A.piutang, 0, M(28.5))]);
  await jurnal(D("2026-11-29"), "Penerimaan terekonsiliasi RCP-2026-0001 — INV-2026-0001", "AUTO_RECEIPT", "Receipt", "RCP-2026-0001",
    [L(A.kas, M(30), 0), L(A.piutang, 0, M(30))]);
  await jurnal(D("2026-12-04"), "Penerimaan terekonsiliasi RCP-2026-0002 — INV-2026-0001", "AUTO_RECEIPT", "Receipt", "RCP-2026-0002",
    [L(A.kas, M(27), 0), L(A.piutang, 0, M(27))]);
  await jurnal(D("2026-12-09"), "Penerimaan terekonsiliasi RCP-2026-0004 — INV-2026-0004", "AUTO_RECEIPT", "Receipt", "RCP-2026-0004",
    [L(A.kas, M(80), 0), L(A.piutang, 0, M(80))]);
  await jurnal(D("2026-12-05"), "Beban perlengkapan jamaah & sewa bus manasik (demo)", "MANUAL", null, null,
    [L(A.beban, M(12.5), 0), L(A.kas, 0, M(12.5))]);

  // ===== Batch 3: Engine komisi agen & refund (ADR-009/010) =====
  // Akrual komisi AG-001 dari rekonsiliasi RCP-2026-0004: basis Rp80 jt × 250 bps = Rp2 jt
  const kms1 = await db.commission.create({ data: {
    tenantId: tenant.id, agentId: agents[0].id, bookingId: b4.id, receiptId: r4.id,
    number: "KMS-2026-0001", basisAmount: M(80), rateBps: 250, amount: M(2),
    status: "accrued", accrualAt: D("2026-12-09T16:05:00"), journalRef: "JRN-2026-0015",
  } });
  await jurnal(D("2026-12-09"), "Akrual komisi agen KMS-2026-0001 — Agen Cahaya Madinah (BKG-2026-004)", "AUTO_COMMISSION", "Commission", "KMS-2026-0001",
    [L(A.bebanKomisi, M(2), 0), L(A.utangKomisi, 0, M(2))]);

  // Permintaan refund penuh atas RCP-2026-0006 — menunggu persetujuan Direktur (L1) di UI
  await db.refund.create({ data: {
    tenantId: tenant.id, bookingId: b9.id, receiptId: r6.id, number: "RFD-2026-0001",
    kind: "full", amount: M(28.5), installmentNo: 1, installmentTotal: 1,
    reason: "Pembatalan paket oleh jamaah sebelum manasik akhir — dana dikembalikan penuh via transfer BCA (demo).",
    channel: "transfer_bca", status: "pending", requestedBy: finance.name,
    createdAt: D("2026-12-17T14:20:00"),
  } });

  // Batch 4 (ADR-011): refund PARSIAL cicilan 1/2 atas RCP-2026-0004 (Rp80 jt → refund Rp20 jt)
  // status approved_l1 — tinggal persetujuan Finance (L2) lalu proses di UI.
  await db.refund.create({ data: {
    tenantId: tenant.id, bookingId: b4.id, receiptId: r4.id, number: "RFD-2026-0002",
    kind: "partial", amount: M(20), installmentNo: 1, installmentTotal: 2,
    reason: "Satu jamaah batal — refund cicilan pertama via transfer BCA; sisanya cicilan kedua bulan depan.",
    channel: "transfer_bca", status: "approved_l1",
    requestedBy: finance.name,
    approvedBy1: direktur.name, approvedAt1: D("2026-12-18T09:10:00"),
    createdAt: D("2026-12-17T16:40:00"),
  } });

  // Batch 4 (ADR-012): komisi TIERED AG-004 — kumulatif Rp114 jt → Gold (250 bps) → Rp2,85 jt
  const kms2 = await db.commission.create({ data: {
    tenantId: tenant.id, agentId: agentTiered.id, bookingId: b11.id, receiptId: r11.id,
    number: "KMS-2026-0002", basisAmount: M(114), rateBps: 250, tierName: "Gold", amount: M(2.85),
    status: "accrued", accrualAt: D("2026-12-15T11:30:00"), journalRef: "JRN-2026-0016",
  } });
  await jurnal(D("2026-12-15"), "Akrual komisi tingkatan KMS-2026-0002 — Agen Nur Filrah Gold 2,5% (BKG-2026-011)", "AUTO_COMMISSION", "Commission", "KMS-2026-0002",
    [L(A.bebanKomisi, M(2.85), 0), L(A.utangKomisi, 0, M(2.85))]);
  // ===== Batch 7 — payout komisi (dibayar) agar rekap SPT Masa PPh 23 berisi data nyata =====
  // KMS-2026-0001: Rp2.000.000, PPh 23 2% = Rp40.000, netto Rp1.960.000
  await db.commission.update({ where: { id: kms1.id }, data: { status: "paid", paidAt: D("2026-12-16T10:05:00"), payoutRef: "BCA/FT/20261216/0121" } });
  await jurnal(D("2026-12-16"), "Payout komisi KMS-2026-0001 — Agen Cahaya Madinah (netto Rp1.960.000, PPh 23 Rp40.000)", "COMMISSION_PAYOUT", "Commission", "KMS-2026-0001",
    [L(A.utangKomisi, M(2), 0), L(A.kas, 0, 1_960_000), L(A.utangPajak, 0, 40_000)]);
  // KMS-2026-0002: Rp2.850.000, PPh 23 2% = Rp57.000, netto Rp2.793.000
  await db.commission.update({ where: { id: kms2.id }, data: { status: "paid", paidAt: D("2026-12-17T09:35:00"), payoutRef: "BCA/FT/20261217/0122" } });
  await jurnal(D("2026-12-17"), "Payout komisi KMS-2026-0002 — Agen Nur Filrah (netto Rp2.793.000, PPh 23 Rp57.000)", "COMMISSION_PAYOUT", "Commission", "KMS-2026-0002",
    [L(A.utangKomisi, M(2.85), 0), L(A.kas, 0, 2_793_000), L(A.utangPajak, 0, 57_000)]);

  // Jurnal pendukung booking b11 (invoice + receipt) agar cerita keuangan konsisten
  await jurnal(D("2026-12-12"), `Penerbitan invoice ${i11.number} — ${b11.code}`, "AUTO_INVOICE", "Invoice", i11.number,
    [L(A.piutang, M(114), 0), L(A.pendapatan, 0, M(114))]);
  await jurnal(D("2026-12-15"), `Penerimaan terekonsiliasi RCP-2026-0009 — ${i11.number}`, "AUTO_RECEIPT", "Receipt", "RCP-2026-0009",
    [L(A.kas, M(114), 0), L(A.piutang, 0, M(114))]);

  await db.auditEvent.createMany({ data: [
    audit("Rina Marlina", "FINANCE", "COMMISSION_ACCRUED", "Commission", "KMS-2026-0001", "Akrual komisi KMS-2026-0001 untuk Agen Cahaya Madinah — basis Rp80.000.000, komisi Rp2.000.000", D("2026-12-09T16:05:00")),
    audit("Rina Marlina", "FINANCE", "REFUND_REQUESTED", "Refund", "RFD-2026-0001", "Refund RFD-2026-0001 diajukan atas receipt RCP-2026-0006 — Rp28.500.000 (pembatalan paket)", D("2026-12-17T14:21:00")),
    audit("Hj. Suryadi Wibowo", "DIREKTUR", "REFUND_APPROVED_L1", "Refund", "RFD-2026-0002", "Refund parsial RFD-2026-0002 disetujui Level 1 (Direktur) — Rp20.000.000 cicilan 1/2", D("2026-12-18T09:10:00")),
    audit("Rina Marlina", "FINANCE", "COMMISSION_ACCRUED", "Commission", "KMS-2026-0002", "Akrual komisi tingkatan KMS-2026-0002 untuk Agen Nur Filrah — kumulatif Gold 2,5%, komisi Rp2.850.000", D("2026-12-15T11:30:00")),
  ]});
  await db.outboxEvent.createMany({ data: [
    { tenantId: tenant.id, aggregateType: "Commission", aggregateId: "KMS-2026-0001", eventType: "CommissionAccrued", payload: JSON.stringify({ commission: "KMS-2026-0001", agent: "AG-001", amount: M(2) }), status: "delivered", processedAt: D("2026-12-09T16:06:00"), availableAt: D("2026-12-09T16:05:00") },
    { tenantId: tenant.id, aggregateType: "Refund", aggregateId: "RFD-2026-0001", eventType: "RefundRequested", payload: JSON.stringify({ refund: "RFD-2026-0001", receipt: "RCP-2026-0006", amount: M(28.5) }), status: "pending", availableAt: D("2026-12-17T14:21:00") },
    { tenantId: tenant.id, aggregateType: "Refund", aggregateId: "RFD-2026-0002", eventType: "RefundApprovedL1", payload: JSON.stringify({ refund: "RFD-2026-0002", kind: "partial", amount: M(20) }), status: "delivered", processedAt: D("2026-12-18T09:11:00"), availableAt: D("2026-12-18T09:10:00") },
    { tenantId: tenant.id, aggregateType: "Commission", aggregateId: "KMS-2026-0002", eventType: "CommissionAccrued", payload: JSON.stringify({ commission: "KMS-2026-0002", agent: "AG-004", tier: "Gold", amount: M(2.85) }), status: "delivered", processedAt: D("2026-12-15T11:31:00"), availableAt: D("2026-12-15T11:30:00") },
  ]});

  // ===== Batch 2: Brankas dokumen (berkas sintetis) =====
  const vaultDir = path.join(process.cwd(), "vault-demo");
  mkdirSync(path.join(vaultDir, String(tenant.id)), { recursive: true });
  const pdfDemo = (judul) => Buffer.from(
    `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 120>>stream\nBT /F1 14 Tf 60 760 Td (${judul}) Tj ET\nBT /F1 10 Tf 60 730 Td (Dokumen sintetis untuk demo MHUTU - bukan dokumen resmi.) Tj ET\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`
  );
  const png1x1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M+ACzEAAI0BA/iZRdsAAAAASUVORK5CYII=", "base64");
  const mkVault = async (data, buf, ext) => {
    const storageKey = `${tenant.id}/${randomUUID()}${ext}`;
    writeFileSync(path.join(vaultDir, storageKey), buf);
    return db.vaultFile.create({ data: {
      ...data, tenantId: tenant.id, sha256: createHash("sha256").update(buf).digest("hex"), storageKey,
    } });
  };
  const pdf1 = pdfDemo("Kontrak Vendor Hotel Makkah (DEMO)");
  await mkVault({ pilgrimId: null, docType: "kontrak", title: "Kontrak vendor hotel Makkah (batch UMR-0101)", fileName: "kontrak-hotel-makkah-demo.pdf", mimeType: "application/pdf", sizeBytes: pdf1.length, status: "tersimpan", scanNote: "Malware scan (stub demo): magic bytes valid, tidak ada pola berbahaya.", uploadedBy: finance.name, uploadedById: finance.id }, pdf1, ".pdf");
  const pdf2 = pdfDemo("Izin PIHK K-118/DEMO/2023 (DEMO)");
  await mkVault({ pilgrimId: null, docType: "izin", title: "Izin PIHK K-118/DEMO/2023", fileName: "izin-pihk-demo.pdf", mimeType: "application/pdf", sizeBytes: pdf2.length, status: "tersimpan", scanNote: "Malware scan (stub demo): magic bytes valid, tidak ada pola berbahaya.", uploadedBy: kepatuhan.name, uploadedById: kepatuhan.id }, pdf2, ".pdf");
  await mkVault({ pilgrimId: pilgrims[0].id, docType: "foto_4x6", title: "Foto 4x6 Nurhayati Simatupang", fileName: "foto-nurhayati-demo.png", mimeType: "image/png", sizeBytes: png1x1.length, status: "tersimpan", scanNote: "Malware scan (stub demo): magic bytes valid, tidak ada pola berbahaya.", uploadedBy: ops.name, uploadedById: ops.id }, png1x1, ".png");

  // ===== Batch 4.5: Engine 5.1 Policy & Compliance Registry (ENTRI DEMO SINTETIS) =====
  // Judul aturan adalah CONTOH UNTUK MENGGUNI MESIN — bukan rujukan regulasi sungguhan.
  // Produksi: entri diisi tim kepatuhan terhadap sumber resmi yang diverifikasi.
  await db.policyItem.createMany({ data: [
    { tenantId: tenant.id, code: "POL-2026-001", title: "Ketentuan masa berlaku paspor jamaah untuk keberangkatan umrah (contoh demo)", jurisdiction: "id", issuer: "Penerbit yurisdiksi Indonesia (contoh)", sourceUrl: "https://contoh-sumber-demo.example/ketentuan-paspor", sourceVerifiedAt: D("2026-11-20"), category: "dokumen_jamaah", version: "v1.2", effectiveFrom: D("2026-01-01"), effectiveUntil: null, nextReviewAt: D("2027-02-20"), ownerRole: "KEPATUHAN", impactSummary: "Checklist paspor jamaah, peringatan H-60 di halaman keberangkatan, gate dokumen jamaah" },
    { tenantId: tenant.id, code: "POL-2026-002", title: "Kelengkapan dokumen visum & manasik bagi peziarah (contoh demo)", jurisdiction: "sa", issuer: "Penerbit yurisdiksi Arab Saudi (contoh)", sourceUrl: null, category: "dokumen_jamaah", version: "v1.0", effectiveFrom: D("2026-06-01"), effectiveUntil: null, nextReviewAt: D("2027-01-15"), ownerRole: "OPERASIONAL", impactSummary: "Gate visa keberangkatan, checklist dokumen, format manifest (adaptor resmi bila tersedia)" },
    { tenantId: tenant.id, code: "POL-2026-003", title: "Dana titipan jamaah wajib terpisah dari kas operasional (contoh demo)", jurisdiction: "id", issuer: "Kebijakan akuntansi internal tenant (contoh)", sourceUrl: null, category: "keuangan", version: "v2.0", effectiveFrom: D("2026-03-01"), effectiveUntil: null, nextReviewAt: D("2026-12-20"), ownerRole: "FINANCE", impactSummary: "Struktur jurnal, pemisahan kas, laporan per keberangkatan" },
    { tenantId: tenant.id, code: "POL-2026-004", title: "Basis pemrosesan data pribadi jamaah & retensi dokumen paspor (contoh demo)", jurisdiction: "id", issuer: "Penerbit yurisdiksi Indonesia (contoh)", sourceUrl: "https://contoh-sumber-demo.example/pdp", sourceVerifiedAt: D("2026-10-05"), category: "privasi", version: "v1.1", effectiveFrom: D("2025-10-17"), effectiveUntil: null, nextReviewAt: D("2026-12-10"), ownerRole: "KEPATUHAN", impactSummary: "Formulir consent, retensi vault, ekspor data, redaksi sebelum AI" },
    { tenantId: tenant.id, code: "POL-2026-005", title: "Etika pesan massal: consent kanal, frekuensi, dan suppression list (contoh demo)", jurisdiction: "global", issuer: "Kebijakan pemasaran internal tenant (contoh)", sourceUrl: null, category: "pemasaran", version: "v1.0", effectiveFrom: D("2026-02-01"), effectiveUntil: null, nextReviewAt: D("2027-02-01"), ownerRole: "SALES", impactSummary: "Template broadcast, suppression list lintas kanal, atribusi kampanye" },
  ]});

  // ===== Batch 4.5: Engine 5.4 Supplier Reliability =====
  const suppliers = await Promise.all([
    db.supplier.create({ data: { tenantId: tenant.id, code: "SUP-001", displayName: "Hotel Dar Al Eiman Al Safwa (demo)", category: "hotel", contactName: "Mohammed A.", phone: "+966 12-555-0101", country: "SA", contractNote: "Allotment 24 kamar per keberangkatan, tanpa deposit (demo)." } }),
    db.supplier.create({ data: { tenantId: tenant.id, code: "SUP-002", displayName: "Transport Safa Line (demo)", category: "transport", contactName: "Ahmed K.", phone: "+966 55-555-0102", country: "SA", contractNote: "Bus GMC 45 seat + driver Yemeni, inklusive BBM (demo)." } }),
    db.supplier.create({ data: { tenantId: tenant.id, code: "SUP-003", displayName: "Katering Zahra Foods (demo)", category: "catering", contactName: "Bu Siti", phone: "+62 812-555-0103", country: "ID", contractNote: "Diet menu & catering senin-kamis (demo)." } }),
    db.supplier.create({ data: { tenantId: tenant.id, code: "SUP-004", displayName: "Handling Nur Muthmainnah (demo)", category: "handling", contactName: "Iqbal", phone: "+62 813-555-0104", country: "ID", contractNote: "Handling Jeddah/Madinah + mutawwif pendampingan (demo)." } }),
  ]);

  await db.supplierOrder.createMany({ data: [
    { tenantId: tenant.id, supplierId: suppliers[0].id, departureId: deps[0].id, number: "PO-2026-0001", serviceDesc: "24 kamar Makkah 5 malam (UMR-0101)", currency: "SAR", amount: 58000, rateToIdr: 4200, status: "dikonfirmasi", promisedAt: D("2027-01-05") },
    { tenantId: tenant.id, supplierId: suppliers[1].id, departureId: deps[0].id, number: "PO-2026-0002", serviceDesc: "Bus 45 seat Makkah-Madinah full program (UMR-0101)", currency: "SAR", amount: 9500, rateToIdr: 4200, status: "dipesan", promisedAt: D("2027-01-08") },
    { tenantId: tenant.id, supplierId: suppliers[2].id, departureId: deps[0].id, number: "PO-2026-0003", serviceDesc: "Box meal 37 pax manasik akbar", currency: "IDR", amount: 4250000, rateToIdr: 1, status: "terpenuhi", promisedAt: D("2026-12-28"), fulfilledAt: D("2026-12-27"), evidenceNote: "Berita acara penerimaan + foto distribusi (demo)" },
    { tenantId: tenant.id, supplierId: suppliers[3].id, departureId: deps[1].id, number: "PO-2026-0004", serviceDesc: "Handling & mutawwif UMR-T0202 (24 pax)", currency: "USD", amount: 3100, rateToIdr: 15800, status: "dipesan", promisedAt: D("2027-01-28") },
    { tenantId: tenant.id, supplierId: suppliers[1].id, departureId: deps[4].id, number: "PO-2026-0005", serviceDesc: "Bus keberangkatan November (UMR-2611)", currency: "SAR", amount: 9000, rateToIdr: 4150, status: "bermasalah", promisedAt: D("2026-11-06"), fulfilledAt: null, evidenceNote: null },
    { tenantId: tenant.id, supplierId: suppliers[0].id, departureId: deps[1].id, number: "PO-2026-0006", serviceDesc: "18 kamar Madinah 6 malam (UMR-T0202)", currency: "SAR", amount: 33000, rateToIdr: 4200, status: "dikonfirmasi", promisedAt: D("2027-01-30") },
  ]});

  // ===== Batch 4.5: Engine 5.5 Case Management =====
  const kasus1 = await db.caseFile.create({ data: {
    tenantId: tenant.id, number: "CASE-2026-0001", caseType: "dokumen_darurat", title: "3 jamaah BKG-2026-003 belum menyerahkan paspor",
    priority: "tinggi", refType: "Booking", refPublicId: "BKG-2026-003", status: "ditangani", ownerRole: "OPERASIONAL",
    openedAt: D("2026-12-16T09:30:00"),
  } });
  const kasus2 = await db.caseFile.create({ data: {
    tenantId: tenant.id, number: "CASE-2026-0002", caseType: "dispute_vendor", title: "Bus UMR-2611 terlambat 90 menit dari janji (PO-2026-0005)",
    priority: "sedang", refType: "SupplierOrder", refPublicId: "PO-2026-0005", status: "eskalasi", ownerRole: "DIREKTUR",
    openedAt: D("2026-11-08T20:10:00"),
  } });
  const kasus3 = await db.caseFile.create({ data: {
    tenantId: tenant.id, number: "CASE-2026-0003", caseType: "komplain", title: "Rooming list tidak sesuai permintaan bertetangga (BKG-2026-005)",
    priority: "rendah", refType: "Booking", refPublicId: "BKG-2026-005", status: "selesai", ownerRole: "OPERASIONAL",
    openedAt: D("2026-12-10T11:00:00"), resolution: "Rooming list direvisi; konfirmasi tertulis dikirim ke jamaah (demo).",
  } });
  await db.caseUpdate.createMany({ data: [
    { caseId: kasus1.id, actorName: ops.name, actorRole: "OPERASIONAL", note: "Kasus dibuka — kontak keluarga 3 jamaah dilakukan via WA resmi.", evidenceNote: "Log WA ke agen (demo)", createdAt: D("2026-12-16T09:35:00") },
    { caseId: kasus1.id, actorName: ops.name, actorRole: "OPERASIONAL", note: "1 paspor diterima; 2 sisanya dijadwalkan serah terima hari Sabtu.", createdAt: D("2026-12-17T10:15:00") },
    { caseId: kasus2.id, actorName: kepatuhan.name, actorRole: "KEPATUHAN", note: "Dispute dicatat sebagai bukti SLA pemasok — status pesanan → bermasalah.", evidenceNote: "Kuitansi waktu boarding (demo)", createdAt: D("2026-11-08T20:20:00") },
    { caseId: kasus2.id, actorName: direktur.name, actorRole: "DIREKTUR", note: "Eskalasi: tunda pembayaran PO berikutnya sampai nota penjelasan resmi.", createdAt: D("2026-11-10T08:00:00") },
    { caseId: kasus3.id, actorName: ops.name, actorRole: "OPERASIONAL", note: "Permintaan jamaah dicatat lalu dipenuhi hotel.", createdAt: D("2026-12-10T13:30:00") },
    { caseId: kasus3.id, actorName: ops.name, actorRole: "OPERASIONAL", note: "Status: ditangani → selesai. Rooming direvisi dan dikonfirmasi.", createdAt: D("2026-12-11T09:00:00") },
  ]});

  // ===== Batch 2: Notifikasi in-app =====
  await db.notification.createMany({ data: [
    { tenantId: tenant.id, role: "FINANCE", title: "Eksepsi rekonsiliasi RCP-2026-0007", body: "Penerimaan gateway Rp10.000.000 tidak cocok dengan mutasi bank — perlu pemeriksaan manual.", severity: "danger", channel: "inapp", refType: "Receipt", refId: "RCP-2026-0007", createdAt: D("2026-12-16T10:56:00") },
    { tenantId: tenant.id, role: "DIREKTUR", title: "Permintaan persetujuan refund RFD-2026-0001", body: "Refund penuh Rp28.500.000 atas RCP-2026-0006 (pembatalan paket) menunggu persetujuan Direktur (L1).", severity: "warning", channel: "inapp", refType: "Refund", refId: "RFD-2026-0001", createdAt: D("2026-12-17T14:21:00") },
    { tenantId: tenant.id, role: "FINANCE", title: "Refund RFD-2026-0002 disetujui Direktur (L1)", body: "Refund parsial Rp20.000.000 (cicilan 1/2) atas RCP-2026-0004 disetujui L1 — lanjutkan persetujuan L2 lalu proses dana.", severity: "info", channel: "inapp", refType: "Refund", refId: "RFD-2026-0002", createdAt: D("2026-12-18T09:11:00") },
    { tenantId: tenant.id, role: "FINANCE", title: "Invoice INV-2026-0005 jatuh tempo", body: "Invoice Rp52.000.000 (BKG-2026-005) melewati jatuh tempo 15 Des 2026 dan belum lunas.", severity: "warning", channel: "inapp", refType: "Invoice", refId: "INV-2026-0005", createdAt: D("2026-12-16T08:00:00") },
    { tenantId: tenant.id, role: "KEPATUHAN", title: "Izin PIHK jatuh tempo 28 hari", body: "K-118/DEMO/2023 berakhir 15 Jan 2027 — segera ajukan perpanjangan.", severity: "warning", channel: "inapp", refType: "License", refId: "K-118/DEMO/2023", createdAt: D("2026-12-16T11:22:00") },
    { tenantId: tenant.id, role: "OPERASIONAL", title: "Readiness UMR-0101: perlengkapan 30/37", body: "7 set koper & seragam belum tersedia — jadwal distribusi ulang perlu ditetapkan.", severity: "warning", channel: "inapp", refType: "Departure", refId: "UMR-0101", createdAt: D("2026-12-17T15:36:00") },
    { tenantId: tenant.id, role: null, title: "Manasik akbar 28 Desember 2026", body: "Seluruh tim dibekali materi manasik terbaru di Pusat Manasik (simulasi).", severity: "info", channel: "inapp", createdAt: D("2026-12-17T09:00:00") },
    { tenantId: tenant.id, role: "DIREKTUR", title: "Ringkasan mingguan (demo)", body: "Penerimaan terekonsiliasi Rp262,5 jt · 10 booking aktif · 1 eksepsi rekonsiliasi terbuka.", severity: "info", channel: "inapp", createdAt: D("2026-12-18T07:30:00") },
  ]});

  // ===== Batch 5 — F003 config berversi (v2 SAR efektif 2027 = uji resolusi versi) =====
  await db.configItem.createMany({ data: [
    { tenantId: tenant.id, key: "kurs_usd_idr", value: "15800", valueType: "int", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: direktur.name, note: "Bawaan awal tenant" },
    { tenantId: tenant.id, key: "kurs_sar_idr", value: "4200", valueType: "int", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: direktur.name, note: "Bawaan awal tenant" },
    { tenantId: tenant.id, key: "kurs_sar_idr", value: "4250", valueType: "int", version: 2, effectiveFrom: D("2027-01-01"), updatedByName: finance.name, note: "Kurs budget 2027 — efektif tahun depan (versi lama tetap)" },
    { tenantId: tenant.id, key: "pengingat_izin_hari", value: "14", valueType: "int", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: kepatuhan.name },
    { tenantId: tenant.id, key: "batas_anomali_pembayaran", value: "7", valueType: "int", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: finance.name },
    { tenantId: tenant.id, key: "cutoff_penjualan", value: "7", valueType: "int", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: direktur.name },
    // Batch 6 (ADR-030) — adapter notifikasi (bawaan: none = dry-run)
    { tenantId: tenant.id, key: "notif_email_adapter", value: "none", valueType: "text", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: direktur.name, note: "Dry-run bawaan — produksi: smtp/http (kredensial di env)" },
    { tenantId: tenant.id, key: "notif_wa_adapter", value: "none", valueType: "text", version: 1, effectiveFrom: D("2026-12-01"), updatedByName: direktur.name, note: "Dry-run bawaan — produksi: http gateway WA" },
  ]});

  // ===== Batch 5 — F051 onboarding =====
  await db.onboardingTask.createMany({ data: [
    { tenantId: tenant.id, step: 1, code: "ONB-01", title: "Lengkapi profil tenant & slug katalog", desc: "Nama, slug publik, zona waktu operasi.", roleHint: "DIREKTUR", done: true, doneAt: D("2026-12-02T10:00:00"), doneBy: direktur.name },
    { tenantId: tenant.id, step: 2, code: "ONB-02", title: "Daftarkan izin usaha (PIHK/SIPOU)", desc: "Registry izin + tanggal kedaluwarsa untuk pengingat otomatis.", roleHint: "KEPATUHAN", done: true, doneAt: D("2026-12-02T14:00:00"), doneBy: kepatuhan.name },
    { tenantId: tenant.id, step: 3, code: "ONB-03", title: "Atur konfigurasi kurs & cutoff", desc: "Kurs default, cutoff penjualan, jendela anomali.", roleHint: "FINANCE", done: true, doneAt: D("2026-12-03T09:00:00"), doneBy: finance.name },
    { tenantId: tenant.id, step: 4, code: "ONB-04", title: "Muat katalog paket & jadwal keberangkatan", desc: "Minimal 1 paket published dengan keberangkatan aktif.", roleHint: "OPERASIONAL", done: true, doneAt: D("2026-12-03T11:00:00"), doneBy: ops.name },
    { tenantId: tenant.id, step: 5, code: "ONB-05", title: "Aktifkan jaringan agen & tingkat komisi", desc: "Kode agen, mode komisi, target tahunan.", roleHint: "DIREKTUR", done: false, doneAt: null, doneBy: null },
    { tenantId: tenant.id, step: 6, code: "ONB-06", title: "Pelatihan tim: gate keberangkatan & rekonsiliasi", desc: "Playbook halaman kesiapan + keuangan; checklist selesai tercatat di audit.", roleHint: "DIREKTUR", done: false, doneAt: null, doneBy: null },
  ]});

  // ===== Batch 5 — F015/F016 inventaris =====
  const invKoper = await db.inventoryItem.create({ data: { tenantId: tenant.id, sku: "KOPER-25", name: "Koper 25 kg MHUTU (demo)", category: "perlengkapan", unit: "pcs", qtyOnHand: 35, reorderPoint: 10, unitCostAmount: 850000 } });
  const invSeragam = await db.inventoryItem.create({ data: { tenantId: tenant.id, sku: "SERAGAM-M", name: "Seragam jamaah ukuran M", category: "perlengkapan", unit: "pcs", qtyOnHand: 42, reorderPoint: 12, unitCostAmount: 320000 } });
  const invSablon = await db.inventoryItem.create({ data: { tenantId: tenant.id, sku: "KIT-DOA", name: "Set tasbih + buku doa", category: "kit", unit: "set", qtyOnHand: 60, reorderPoint: 15, unitCostAmount: 85000 } });
  const invBuku = await db.inventoryItem.create({ data: { tenantId: tenant.id, sku: "BUKU-MANASIK", name: "Buku manasik revisi 2026", category: "kit", unit: "pcs", qtyOnHand: 1, reorderPoint: 60, unitCostAmount: 45000 } });
  await db.stockMovement.createMany({ data: [
    { tenantId: tenant.id, itemId: invKoper.id, kind: "PEMBELIAN", qty: 40, balanceAfter: 40, refType: "SupplierOrder", refId: "PO-2026-0001", note: "Pengiriman gelombang 1 (demo)", actorName: ops.name, occurredAt: D("2026-12-05T10:00:00") },
    { tenantId: tenant.id, itemId: invKoper.id, kind: "PENGELUARAN", qty: -5, balanceAfter: 35, refType: "Departure", refId: "UMR-0101", note: "Sampel distribusi uji kualitas", actorName: ops.name, occurredAt: D("2026-12-10T10:00:00") },
    { tenantId: tenant.id, itemId: invSeragam.id, kind: "PEMBELIAN", qty: 45, balanceAfter: 45, note: "Pembelian awal (demo)", actorName: ops.name, occurredAt: D("2026-12-05T10:10:00") },
    { tenantId: tenant.id, itemId: invSeragam.id, kind: "PENGELUARAN", qty: -3, balanceAfter: 42, refType: "Departure", refId: "UMR-0101", note: "Cek ukuran jamaah besar", actorName: ops.name, occurredAt: D("2026-12-11T09:00:00") },
    { tenantId: tenant.id, itemId: invSablon.id, kind: "PEMBELIAN", qty: 60, balanceAfter: 60, note: "Pembelian awal (demo)", actorName: ops.name, occurredAt: D("2026-12-05T10:20:00") },
    { tenantId: tenant.id, itemId: invBuku.id, kind: "PEMBELIAN", qty: 50, balanceAfter: 50, note: "Pembelian awal (demo)", actorName: ops.name, occurredAt: D("2026-12-06T09:00:00") },
    { tenantId: tenant.id, itemId: invBuku.id, kind: "PENGELUARAN", qty: -49, balanceAfter: 1, refType: "Departure", refId: "UMR-2611", note: "Distribusi penuh batch UMR-2611 (demo)", actorName: ops.name, occurredAt: D("2026-11-01T08:00:00") },
  ]});
  await db.kitRequirement.createMany({ data: [
    { departureId: deps[0].id, itemId: invKoper.id, qtyPerPilgrim: 1 },
    { departureId: deps[0].id, itemId: invSeragam.id, qtyPerPilgrim: 1 },
    { departureId: deps[0].id, itemId: invSablon.id, qtyPerPilgrim: 1 },
    { departureId: deps[0].id, itemId: invBuku.id, qtyPerPilgrim: 1 },
    { departureId: deps[1].id, itemId: invKoper.id, qtyPerPilgrim: 1 },
    { departureId: deps[1].id, itemId: invSablon.id, qtyPerPilgrim: 1 },
  ]});

  // ===== Batch 5 — F011 kurs & F014 fee =====
  await db.fxRate.createMany({ data: [
    { tenantId: tenant.id, currency: "SAR", rateToIdr: 4200, asOf: D("2026-12-01"), source: "manual_terdokumentasi" },
    { tenantId: tenant.id, currency: "SAR", rateToIdr: 4250, asOf: D("2026-12-18"), source: "manual_terdokumentasi" },
    { tenantId: tenant.id, currency: "USD", rateToIdr: 15800, asOf: D("2026-12-18"), source: "manual_terdokumentasi" },
  ]});
  await db.feeSchedule.createMany({ data: [
    { tenantId: tenant.id, channel: "transfer_bca", feeBps: 0, fixedFeeAmount: 0, settlementDays: 1, active: true },
    { tenantId: tenant.id, channel: "va_mandiri", feeBps: 4, fixedFeeAmount: 2500, settlementDays: 1, active: true },
    { tenantId: tenant.id, channel: "gateway", feeBps: 29, fixedFeeAmount: 0, settlementDays: 2, active: true },
    { tenantId: tenant.id, channel: "tunai", feeBps: 0, fixedFeeAmount: 0, settlementDays: 0, active: true },
  ]});

  // ===== Batch 5 — F046 SOP berversi =====
  await db.sopDocument.createMany({ data: [
    { tenantId: tenant.id, code: "SOP-DEP-01", title: "Prosedur gate keberangkatan H-7", version: "v1.0", status: "dicabut", effectiveFrom: D("2026-08-01"), summary: "Checklist awal gate keberangkatan (dicabut: diganti v2.0).", ownerRole: "OPERASIONAL", supersededBy: "SOP-DEP-01@v2.0", createdAt: D("2026-07-20") },
    { tenantId: tenant.id, code: "SOP-DEP-01", title: "Prosedur gate keberangkatan H-7 (hard gate)", version: "v2.0", status: "efektif", effectiveFrom: D("2026-12-01"), summary: "Hard blocker mengalahkan persentase kesiapan; keputusan DILARANG otomatis bila gate blocked. Bukti: readiness + audit.", ownerRole: "OPERASIONAL", createdAt: D("2026-11-28") },
    { tenantId: tenant.id, code: "SOP-FIN-02", title: "Rekonsiliasi penerimaan harian", version: "v1.0", status: "efektif", effectiveFrom: D("2026-10-01"), summary: "Setiap penerimaan dicocokkan mutasi rekening; eksepsi masuk antrean pemeriksaan; posting jurnal otomatis.", ownerRole: "FINANCE", createdAt: D("2026-09-25") },
    { tenantId: tenant.id, code: "SOP-FIN-02", title: "Rekonsiliasi penerimaan harian (draf revisi fee)", version: "v1.1", status: "draft", summary: "Tambahan: pemetaan fee kanal (F014) sebelum pencocokan setoran bersih.", ownerRole: "FINANCE", createdAt: D("2026-12-17") },
  ]});

  // ===== Batch 5 — F027 survei (UMR-2611 completed) =====
  const dep2611 = deps[5];
  await db.surveyResponse.createMany({ data: [
    { tenantId: tenant.id, departureId: dep2611.id, respondentName: "Hj. Siti Aminah", qAkomodasi: 4, qPemandu: 5, qTransportasi: 3, qKonsumsi: 4, qKeseluruhan: 4, comment: "Hotel bagus, bus menit terakhir sering molor.", submittedAt: D("2026-11-20T10:00:00") },
    { tenantId: tenant.id, departureId: dep2611.id, respondentName: "Karno Widodo", qAkomodasi: 5, qPemandu: 5, qTransportasi: 3, qKonsumsi: 5, qKeseluruhan: 5, comment: "Muthawwif sangat membantu.", submittedAt: D("2026-11-21T12:00:00") },
    { tenantId: tenant.id, departureId: dep2611.id, respondentName: "Fatimah Zahra", qAkomodasi: 4, qPemandu: 4, qTransportasi: 4, qKonsumsi: 4, qKeseluruhan: 4, comment: null, submittedAt: D("2026-11-22T08:30:00") },
    { tenantId: tenant.id, departureId: dep2611.id, respondentName: "Bagus Prakoso", qAkomodasi: 4, qPemandu: 5, qTransportasi: 3, qKonsumsi: 3, qKeseluruhan: 4, comment: "Konsumsi kota Madinah bisa lebih variatif.", submittedAt: D("2026-11-22T18:00:00") },
    { tenantId: tenant.id, departureId: dep2611.id, respondentName: "Ratna Juwita", qAkomodasi: 5, qPemandu: 4, qTransportasi: 4, qKonsumsi: 4, qKeseluruhan: 5, comment: null, submittedAt: D("2026-11-23T09:15:00") },
  ]});

  // ===== Batch 5 — F026 bagasi (rantai penuh untuk UMR-2611; bagas2 masih dicetak) =====
  const bp2611 = await db.bookingPilgrim.findMany({
    where: { booking: { tenantId: tenant.id, departureId: dep2611.id }, status: "ikut" },
    include: { pilgrim: true },
    take: 4,
  });
  const bagCodes = [];
  for (let i = 0; i < bp2611.length; i++) {
    const code = `BAG-UMR-2611-${String(i + 1).padStart(2, "0")}`;
    bagCodes.push(code);
    const tag = await db.bagTag.create({
      data: {
        tenantId: tenant.id, departureId: dep2611.id, pilgrimId: bp2611[i].pilgrimId,
        code, qrPayload: `mhutu-bag-v1|${code}|B${dep2611.id}P${bp2611[i].pilgrimId}`,
        status: "diserahterima",
      },
    });
    await db.bagScan.createMany({ data: [
      { tagId: tag.id, kind: "SCAN_MASUK", actorName: ops.name, note: "Pengumpulan bandara Soetta (demo)", scannedAt: D("2026-11-08T04:00:00") },
      { tagId: tag.id, kind: "MUAT", actorName: "Petugas bus (demo)", note: "Dimuat bus group 1", scannedAt: D("2026-11-08T05:30:00") },
      { tagId: tag.id, kind: "SERAH", actorName: ops.name, note: "Diterima jamaah — tanpa insiden", scannedAt: D("2026-11-08T21:00:00") },
    ]});
  }
  // 1 tag hilang (dari status dimuat) — insiden tercatat, bukan penghapusan
  const bp0101 = await db.bookingPilgrim.findMany({
    where: { booking: { tenantId: tenant.id, departureId: deps[0].id }, status: "ikut" },
    include: { pilgrim: true },
    take: 2,
  });
  const tagHilang = await db.bagTag.create({
    data: { tenantId: tenant.id, departureId: deps[0].id, pilgrimId: bp0101[0].pilgrimId, code: "BAG-UMR-0101-01", qrPayload: `mhutu-bag-v1|BAG-UMR-0101-01|B${deps[0].id}P${bp0101[0].pilgrimId}`, status: "di_scan_masuk" },
  });
  await db.bagScan.create({ data: { tagId: tagHilang.id, kind: "SCAN_MASUK", actorName: ops.name, note: "Pengumpulan kantor cabang (demo)", scannedAt: D("2026-12-15T08:00:00") } });

  // ===== Batch 5 — F045 broadcast =====
  // Hitung audiens broadcast JUJUR dari consent (pemasaran disetujui) — sama dengan logika kirim
  const consentsMarketing = await db.consent.findMany({
    where: { pilgrim: { tenantId: tenant.id }, purposeCode: "pemasaran", status: "disetujui" },
    select: { pilgrimId: true },
  });
  const consentIds = new Set(consentsMarketing.map((c) => c.pilgrimId));
  const b0101 = await db.bookingPilgrim.findMany({
    where: { booking: { tenantId: tenant.id, departureId: deps[0].id, status: { in: ["pending_payment", "confirmed", "completed"] } }, status: "ikut" },
    include: { pilgrim: true },
  });
  let bcRecipient = 0, bcSuppressed = 0;
  for (const bp of b0101) {
    if (bp.pilgrim.recordStatus === "aktif" && consentIds.has(bp.pilgrimId) && bp.pilgrim.phone) bcRecipient += 1;
    else bcSuppressed += 1;
  }
  await db.broadcastMessage.createMany({ data: [
    { tenantId: tenant.id, title: "Manasik akbar 28 Desember 2026", body: "Undangan manasik akbar untuk jamaah UMR-0101 (kirim patuh-consent) — detail agenda menyusul dari pendamping.", channel: "inapp", audience: "jamaah_keberangkatan", audienceRefId: deps[0].id, status: "terkirim", sentAt: D("2026-12-17T09:00:00"), recipientCount: bcRecipient, suppressedCount: bcSuppressed, consentVersion: "v1.0", sentBy: sales.name, createdAt: D("2026-12-16T15:00:00") },
    { tenantId: tenant.id, title: "Alumni Umrah — program lanjutan Haji Khusus", body: "Kepada alumni umrah: kuota terbatas program haji khusus 2027. Hubungi pendamping Anda.", channel: "wa_stub", audience: "alumni", status: "terjadwal", scheduledFor: D("2027-01-05T09:00:00"), createdAt: D("2026-12-17T16:00:00") },
  ]});

  // ===== Batch 5 — F025 manifest berversi untuk UMR-0101 (snapshot + konflik + checksum) =====
  const bookingsM = await db.booking.findMany({
    where: { tenantId: tenant.id, departureId: deps[0].id, status: { in: ["pending_payment", "confirmed", "completed"] } },
    include: { pilgrims: { where: { status: "ikut" }, include: { pilgrim: { include: { documents: true } } } } },
  });
  const mRows = [];
  let mNo = 0;
  const konflik = [];
  for (const b of bookingsM) {
    for (const bp of b.pilgrims) {
      mNo += 1;
      const expiry = bp.pilgrim.passportExpiry ? bp.pilgrim.passportExpiry.toISOString().slice(0, 10) : null;
      const docVerified = bp.pilgrim.documents.filter((d) => d.status === "terverifikasi").length;
      mRows.push({ no: mNo, bookingCode: b.code, pilgrimName: bp.pilgrim.fullName, gender: bp.pilgrim.gender, passengerType: bp.passengerType, passportMasked: bp.pilgrim.passportMasked, passportExpiry: expiry, docVerified, docTotal: bp.pilgrim.documents.length, phoneMasked: bp.pilgrim.phone ? bp.pilgrim.phone.replace(/(\d{4})\d+(\d{2})/, "$1***$2") : null });
      if (!bp.pilgrim.passportMasked) konflik.push({ code: "C1", row: mNo, detail: `${bp.pilgrim.fullName}: nomor paspor belum tercatat` });
      if (bp.pilgrim.documents.length > 0 && docVerified < bp.pilgrim.documents.length) konflik.push({ code: "C2", row: mNo, detail: `${bp.pilgrim.fullName}: dokumen terverifikasi ${docVerified}/${bp.pilgrim.documents.length}` });
      if (expiry && deps[0].returnDate && new Date(expiry) < deps[0].returnDate) konflik.push({ code: "C3", row: mNo, detail: `${bp.pilgrim.fullName}: paspor kedaluwarsa ${expiry} sebelum kepulangan` });
    }
  }
  const checksumM = createHash("sha256").update(`mhutu-manifest-v1|${1}|` + mRows.map((r) => [r.no, r.bookingCode, r.pilgrimName, r.gender ?? "", r.passportMasked ?? "", r.passportExpiry ?? ""].join("|")).join("\n")).digest("hex");
  await db.manifestVersion.create({ data: {
    departureId: deps[0].id, version: 1, status: "aktif", pilgrimCount: mRows.length,
    payloadJson: JSON.stringify(mRows), conflictsJson: JSON.stringify(konflik),
    checksum: checksumM, generatedBy: ops.name, generatedRole: "OPERASIONAL", generatedAt: D("2026-12-17T16:40:00"),
  } });

  // ===== Batch 7 — Komisi strukturen multi-level (ADR-032) =====
  // Rantai demo: penjualan AG-003 → L1 ke AG-002 (40bps) → L2 ke AG-001 (25bps).
  // Penjualan AG-002 sendiri → L1 ke AG-001 (50bps).
  await db.commissionStructure.createMany({ data: [
    { tenantId: tenant.id, agentId: agents[1].id, uplineAgentId: agents[0].id, level: 1, bps: 50, active: true, note: "Mitra Safwa di bawah Cahaya Madinah (L1)" },
    { tenantId: tenant.id, agentId: agents[1].id, uplineAgentId: agents[0].id, level: 2, bps: 25, active: true, note: "Cahaya Madinah sebagai upline tingkat 2 dari downline Safwa" },
    { tenantId: tenant.id, agentId: agents[2].id, uplineAgentId: agents[1].id, level: 1, bps: 40, active: true, note: "Batu Hijau downline langsung Safwa" },
  ]});

  // ===== Batch 7 — Rooming & penugasan bus UMR-0101 (ADR-031) =====
  // Semua jamaah ikut ditempatkan: kamar quad (maks 4) + 2 bus 22 kursi. Kapasitas keras divalidasi lib.
  const paxRooming = await db.bookingPilgrim.findMany({
    where: { status: "ikut", booking: { tenantId: tenant.id, departureId: deps[0].id, status: { in: ["pending_payment", "confirmed", "completed"] } } },
    orderBy: { id: "asc" },
  });
  for (let i = 0; i < paxRooming.length; i++) {
    const bp = paxRooming[i];
    await db.roomAssignment.create({ data: {
      tenantId: tenant.id, departureId: deps[0].id, bookingPilgrimId: bp.id,
      roomNo: `70${Math.floor(i / 4) + 1}`, roomType: "quad", hotelName: "Amjad Al Diyafah (Makkah)",
      assignedByName: ops.name, assignedRole: "OPERASIONAL",
    } });
    const busIdx = i < 22 ? 0 : 1;
    await db.busAssignment.create({ data: {
      tenantId: tenant.id, departureId: deps[0].id, bookingPilgrimId: bp.id,
      busNo: `BUS-${busIdx + 1}`, seatNo: (i % 22) + 1, capacity: 22,
      plateNo: busIdx === 0 ? "B 7011 TRC" : "B 7012 TRC",
      driverName: busIdx === 0 ? "Pak Sumarno" : "Pak Hartono",
      assignedByName: ops.name, assignedRole: "OPERASIONAL",
    } });
  }
  // ===== Batch 9 — CRM/ERP FULL POWER (ADR-037..043) — seluruh data SINTETIS =====
  const A9 = {
    kas: { kode: "1-1000", nama: "Kas & Bank" },
    akumPenyusutan: { kode: "1-1400", nama: "Akumulasi Penyusutan" },
    persediaan: { kode: "1-1500", nama: "Persediaan" },
    utangPemasok: { kode: "2-2100", nama: "Utang Pemasok" },
    utangPph21: { kode: "2-2500", nama: "Utang PPh 21" },
    beban: { kode: "5-5100", nama: "Beban Operasional" },
    bebanPenyusutan: { kode: "5-5400", nama: "Beban Penyusutan" },
    bebanGaji: { kode: "5-5500", nama: "Beban Gaji & Tunjangan" },
  };
  const L9 = (akun, debit = 0, credit = 0) => ({ accountCode: akun.kode, accountName: akun.nama, debit, credit });
  const jurnal9 = (entryDate, memo, source, refType, refId, lines) =>
    db.journalEntry.create({ data: {
      tenantId: tenant.id,
      number: `JRN-2026-${String(++jrn).padStart(4, "0")}`,
      entryDate, memo, source, refType: refType ?? null, refId: refId ?? null, status: "posted",
      lines: { create: lines },
    } });

  // --- ADR-040: gudang + movement bertanda gudang (invariant qtyOnHand = Σ movement dijaga) ---
  const gudangJkt = await db.warehouse.create({ data: { tenantId: tenant.id, code: "GDG-JKT", name: "Gudang Jakarta (demo)" } });
  const gudangJed = await db.warehouse.create({ data: { tenantId: tenant.id, code: "GDG-JED", name: "Gudang Jeddah (demo)" } });
  await db.stockMovement.create({ data: { tenantId: tenant.id, itemId: invSeragam.id, kind: "PEMBELIAN", qty: 12, balanceAfter: 54, warehouseId: gudangJkt.id, refType: "GoodsReceipt", refId: "GR-2026-0001", note: "Terima seragam 12/20 dari GR-2026-0001 ke gudang Jakarta (demo Batch 9)", actorName: ops.name, occurredAt: D("2026-12-14T10:00:00") } });
  await db.inventoryItem.update({ where: { id: invSeragam.id }, data: { qtyOnHand: 54 } });
  await db.stockMovement.create({ data: { tenantId: tenant.id, itemId: invSeragam.id, kind: "TRANSFER_OUT", qty: -6, balanceAfter: 48, warehouseId: gudangJkt.id, refType: "Transfer", note: "Transfer ke gudang Jeddah (demo)", actorName: ops.name, occurredAt: D("2026-12-15T09:00:00") } });
  await db.stockMovement.create({ data: { tenantId: tenant.id, itemId: invSeragam.id, kind: "TRANSFER_IN", qty: 6, balanceAfter: 54, warehouseId: gudangJed.id, refType: "Transfer", note: "Terima transfer dari Jakarta (demo)", actorName: ops.name, occurredAt: D("2026-12-16T09:00:00") } });

  // --- ADR-039: PO bergaris → GR parsial → faktur + 3-way match (PARTIAL — sah) ---
  const poB9 = await db.supplierOrder.create({ data: {
    tenantId: tenant.id, supplierId: suppliers[2].id, departureId: deps[0].id,
    number: "PO-2026-0007", serviceDesc: "Perlengkapan gelombang 1: box meal + seragam tambahan (demo Batch 9)",
    currency: "IDR", amount: 10650000, rateToIdr: 1, status: "dikonfirmasi", promisedAt: D("2026-12-20"),
  } });
  const poB9lineA = await db.supplierOrderLine.create({ data: { orderId: poB9.id, description: "Box meal 50 pax manasik akbar", qty: 50, unitPriceAmount: 85000 } });
  const poB9lineB = await db.supplierOrderLine.create({ data: { orderId: poB9.id, description: "Seragam jamaah tambahan (item gudang)", qty: 20, unitPriceAmount: 320000, inventoryItemId: invSeragam.id } });
  const grB9 = await db.goodsReceipt.create({ data: {
    tenantId: tenant.id, supplierOrderId: poB9.id, number: "GR-2026-0001",
    receivedAt: D("2026-12-14"), status: "posted", note: "Surat jalan #SJ-8811 (demo)", createdByName: ops.name,
  } });
  await db.goodsReceiptLine.createMany({ data: [
    { goodsReceiptId: grB9.id, orderLineId: poB9lineA.id, qtyReceived: 50, note: "lengkap" },
    { goodsReceiptId: grB9.id, orderLineId: poB9lineB.id, qtyReceived: 12, note: "parsial — sisa 8 menyusul" },
  ] });
  const invB9 = await db.supplierInvoice.create({ data: {
    tenantId: tenant.id, supplierId: suppliers[2].id, supplierOrderId: poB9.id,
    number: "INV-SUP-KZ-0091", invoiceDate: D("2026-12-15"), dueDate: D("2027-01-14"),
    currency: "IDR", amount: 8090000, paidAmount: 0, status: "terbuka", matchStatus: "partial",
    matchDetail: "Baris #A: harga faktur 85000 = harga PO → OK | Baris #B: GR 12/20 (parsial) → PARTIAL",
    note: `Terdaftar sistem INV-SUP-2026-0001 (demo)`,
  } });
  await db.supplierInvoiceLine.createMany({ data: [
    { invoiceId: invB9.id, orderLineId: poB9lineA.id, description: "Box meal 50 pax manasik akbar", qty: 50, unitPriceAmount: 85000, lineTotalAmount: 4250000 },
    { invoiceId: invB9.id, orderLineId: poB9lineB.id, description: "Seragam jamaah tambahan (item gudang)", qty: 12, unitPriceAmount: 320000, lineTotalAmount: 3840000 },
  ] });
  await jurnal9(D("2026-12-15"), `Faktur pemasok ${invB9.number} (Katering Zahra) — partial`, "AUTO_SUPPLIER_INVOICE", "SupplierInvoice", "INV-SUP-2026-0001",
    [L9(A9.beban, 4250000, 0), L9(A9.persediaan, 3840000, 0), L9(A9.utangPemasok, 0, 8090000)]);

  // Faktur terbuka tanpa PO (biaya umum) — demo AP aging + uji HTTP bayar pemasok
  const invB9b = await db.supplierInvoice.create({ data: {
    tenantId: tenant.id, supplierId: suppliers[1].id,
    number: "INV-SUP-SL-2026-114", invoiceDate: D("2026-11-10"), dueDate: D("2026-11-25"),
    currency: "IDR", amount: 12000000, paidAmount: 0, status: "terbuka", matchStatus: null,
    matchDetail: "Faktur tanpa rujukan PO — tidak melewati 3-way match (biaya umum)",
    note: "Sewa bus standby November (demo)",
  } });
  await jurnal9(D("2026-11-10"), `Faktur pemasok ${invB9b.number} — sewa bus standby`, "AUTO_SUPPLIER_INVOICE", "SupplierInvoice", "INV-SUP-2026-0002",
    [L9(A9.beban, 12000000, 0), L9(A9.utangPemasok, 0, 12000000)]);

  // --- ADR-038: aset tetap + run penyusutan 2026-11 (jurnal berimbang) ---
  const _asetBus = await db.fixedAsset.create({ data: { tenantId: tenant.id, code: "AS-2026-001", name: "Bus 44 kursi — B 901 MUH (demo)", category: "kendaraan", acquiredAt: D("2026-07-01"), costAmount: M(800), salvageAmount: M(100), usefulLifeMonths: 60, monthlyAmount: 11666667, note: "BPKB atas nama tenant (demo)" } });
  const _asetRenov = await db.fixedAsset.create({ data: { tenantId: tenant.id, code: "AS-2026-002", name: "Renovasi kantor cabang Jakarta (demo)", category: "bangunan", acquiredAt: D("2026-09-15"), costAmount: M(200), salvageAmount: 0, usefulLifeMonths: 48, monthlyAmount: 4166667 } });
  const _asetPeralatan = await db.fixedAsset.create({ data: { tenantId: tenant.id, code: "AS-2026-003", name: "Set peralatan dokumen & scanner (demo)", category: "peralatan", acquiredAt: D("2026-10-05"), costAmount: M(75), salvageAmount: M(15), usefulLifeMonths: 36, monthlyAmount: 2000000 } });
  const deprTotal = 11666667 + 4166667 + 2000000; // 17.833.334
  const deprJurnal = await jurnal9(D("2026-11-30"), `Penyusutan aset tetap periode 2026-11 (3 aset)`, "DEPRECIATION", "DepreciationRun", "2026-11",
    [L9(A9.bebanPenyusutan, deprTotal, 0), L9(A9.akumPenyusutan, 0, deprTotal)]);
  await db.depreciationRun.create({ data: { tenantId: tenant.id, period: "2026-11", totalAmount: deprTotal, assetCount: 3, journalNumber: deprJurnal.number, createdByName: finance.name } });

  // --- ADR-041: karyawan, presensi, cuti, kandidat, payroll draft ---
  const emp1 = await db.employee.create({ data: { tenantId: tenant.id, employeeNo: "KRY-001", fullName: "Ahmad Fauzi (demo)", position: "Manager Operasional", department: "operasional", employmentType: "tetap", joinDate: D("2024-03-01"), baseSalaryAmount: M(18), pph21TerBps: 150, bankAccountMasked: "****8842", npwpMasked: "**.***.***.X-111.###" } });
  const emp2 = await db.employee.create({ data: { tenantId: tenant.id, employeeNo: "KRY-002", fullName: "Siti Aminah (demo)", position: "Staf Keuangan", department: "keuangan", employmentType: "tetap", joinDate: D("2025-01-15"), baseSalaryAmount: M(9), pph21TerBps: 60, bankAccountMasked: "****3377" } });
  const emp3 = await db.employee.create({ data: { tenantId: tenant.id, employeeNo: "KRY-003", fullName: "Rizky Maulana (demo)", position: "Sales Executive", department: "pemasaran", employmentType: "kontrak", joinDate: D("2026-06-01"), baseSalaryAmount: M(7), pph21TerBps: 45 } });
  const emp4 = await db.employee.create({ data: { tenantId: tenant.id, employeeNo: "KRY-004", fullName: "Dewi Lestari (demo)", position: "Admin Umum", department: "umum", employmentType: "magang", joinDate: D("2026-11-01"), baseSalaryAmount: 1500000, pph21TerBps: 0 } });
  await db.attendanceRecord.createMany({ data: [
    { tenantId: tenant.id, employeeId: emp1.id, dateStr: "2026-12-19", checkInAt: D("2026-12-19T07:55:00"), checkOutAt: D("2026-12-19T17:04:00"), method: "QR", locationNote: "Kantor pusat", locationConsent: true },
    { tenantId: tenant.id, employeeId: emp2.id, dateStr: "2026-12-19", checkInAt: D("2026-12-19T08:12:00"), method: "manual" },
    { tenantId: tenant.id, employeeId: emp3.id, dateStr: "2026-12-18", checkInAt: D("2026-12-18T08:31:00"), checkOutAt: D("2026-12-18T16:58:00"), method: "manual" },
  ] });
  await db.leaveRequest.create({ data: { tenantId: tenant.id, employeeId: emp3.id, kind: "tahunan", startDate: D("2027-01-04"), endDate: D("2027-01-06"), days: 3, status: "menunggu", note: "Acara keluarga (demo)" } });
  await db.jobCandidate.createMany({ data: [
    { tenantId: tenant.id, name: "Farhan Hidayat (demo)", position: "Tour Leader Umrah", yearsExperience: 6, certifications: "MUTOWWIF-B, P3K-DASAR", languageSkill: "ar,en", screeningScore: 74, screeningDetail: "Pengalaman +24 (6 th) | Sertifikasi relevan +20 (2) | Bahasa operasional +30 (AR+EN 30)", status: "screening" },
    { tenantId: tenant.id, name: "Nabila Rahma (demo)", position: "Staf Keuangan", yearsExperience: 2, certifications: "BREVET-A", languageSkill: "en", screeningScore: 32, screeningDetail: "Pengalaman +8 (2 th) | Sertifikasi relevan +10 (1) | Bahasa operasional +14 (EN 14)", status: "baru" },
    { tenantId: tenant.id, name: "Yusuf Ardiansyah (demo)", position: "Tour Leader Umrah", yearsExperience: 10, certifications: "MUTOWWIF-A", languageSkill: "ar", screeningScore: 72, screeningDetail: "Pengalaman +40 (10 th, maks) | Sertifikasi relevan +10 (1) | Bahasa operasional +22 (AR 22)", status: "interview" },
  ] });
  const _payrunB9 = await db.payrollRun.create({ data: {
    tenantId: tenant.id, period: "2026-12", status: "draft", employeeCount: 4, createdByName: finance.name,
    items: { create: [
      { employeeId: emp1.id, baseAmount: M(18), allowanceAmount: M(1.5), deductionAmount: 0, pph21Amount: 270000, netAmount: 19230000 },
      { employeeId: emp2.id, baseAmount: M(9), allowanceAmount: M(0.5), deductionAmount: 0, pph21Amount: 54000, netAmount: 9446000 },
      { employeeId: emp3.id, baseAmount: M(7), allowanceAmount: M(0.5), deductionAmount: 500000, pph21Amount: 31500, netAmount: 6968500 },
      { employeeId: emp4.id, baseAmount: 1500000, allowanceAmount: 0, deductionAmount: 0, pph21Amount: 0, netAmount: 1500000 },
    ] },
    grossTotal: M(18) + M(1.5) + M(9) + M(0.5) + M(7) + M(0.5) + 1500000,
    deductionTotal: 500000,
    pphTotal: 270000 + 54000 + 31500 + 0,
    netTotal: 19230000 + 9446000 + 6968500 + 1500000,
  } });

  // --- ADR-042: CRM aktivitas + rujukan lead ---
  await db.crmActivity.createMany({ data: [
    { tenantId: tenant.id, kind: "wa", subject: "Follow-up paket UMR-0101 ke Bapak Gunawan", detail: "Kirim brosur kamar quad", refType: "Lead", refPublicId: leads[6].publicId, leadId: leads[6].id, dueAt: D("2026-12-22"), ownerName: sales.name, ownerRole: "SALES" },
    { tenantId: tenant.id, kind: "penagihan", subject: "Ingatkan DP invoice " + i1.number, detail: "Sudah 10 hari lewat jatuh tempo", refType: "Invoice", refPublicId: i1.publicId, dueAt: D("2026-12-21"), ownerName: finance.name, ownerRole: "FINANCE" },
    { tenantId: tenant.id, kind: "telepon", subject: "Konfirmasi paspor Bu Ratna", refType: "Lead", refPublicId: leads[7].publicId, leadId: leads[7].id, done: true, doneAt: D("2026-12-17T10:30:00"), outcome: "Paspor sudah keluar — siap kualifikasi penuh", ownerName: sales.name, ownerRole: "SALES" },
  ] });
  await db.lead.update({ where: { id: leads[6].id }, data: { referredByAgentId: agents[0].id } });
  await db.lead.update({ where: { id: leads[7].id }, data: { referredByName: "Hj. Fatimah (jamaah alumni, demo)" } });

  // --- ADR-043: rencana 2026 (aktif, dibanding aktual receipt) & 2027 (draft) ---
  const plan2026 = await db.annualPlan.create({ data: { tenantId: tenant.id, year: 2026, title: "Konsolidasi Umrah & persiapan Haji Khusus", status: "aktif", createdByName: direktur.name } });
  await db.annualPlanTarget.createMany({ data: [
    { planId: plan2026.id, month: 10, productType: "umrah", revenueTargetAmount: M(120), pilgrimTargetQty: 8 },
    { planId: plan2026.id, month: 11, productType: "umrah", revenueTargetAmount: M(160), pilgrimTargetQty: 10 },
    { planId: plan2026.id, month: 12, productType: "umrah", revenueTargetAmount: M(200), pilgrimTargetQty: 14 },
    { planId: plan2026.id, month: 12, productType: "wisata_muslim", revenueTargetAmount: M(60), pilgrimTargetQty: 4 },
  ] });
  const plan2027 = await db.annualPlan.create({ data: { tenantId: tenant.id, year: 2027, title: "Ekspansi Umrah Plus & Wisata Halal", status: "draft", createdByName: direktur.name } });
  await db.annualPlanTarget.createMany({ data: [
    { planId: plan2027.id, month: 1, productType: "umrah", revenueTargetAmount: M(220), pilgrimTargetQty: 16 },
    { planId: plan2027.id, month: 2, productType: "umrah", revenueTargetAmount: M(260), pilgrimTargetQty: 18 },
    { planId: plan2027.id, month: 3, productType: "umrah", revenueTargetAmount: M(300), pilgrimTargetQty: 20 },
    { planId: plan2027.id, month: 5, productType: "haji", revenueTargetAmount: M(500), pilgrimTargetQty: 6 },
    { planId: plan2027.id, month: 7, productType: "wisata_muslim", revenueTargetAmount: M(120), pilgrimTargetQty: 8 },
  ] });
  await db.annualPlanLens.createMany({ data: [
    { planId: plan2027.id, category: "politik", weight: 25, score: 3, note: "Kuota & bilateral tetap konsisten (demo)" },
    { planId: plan2027.id, category: "ekonomi", weight: 20, score: 4, note: "Kurs & daya beli mendukung (demo)" },
    { planId: plan2027.id, category: "sosial", weight: 20, score: 3, note: "Permintaan stabil, kompetisi naik (demo)" },
    { planId: plan2027.id, category: "teknologi", weight: 15, score: 4, note: "Adopsi portal & QR lancar (demo)" },
    { planId: plan2027.id, category: "lingkungan", weight: 10, score: 4, note: "Heat management Makkah (demo)" },
    { planId: plan2027.id, category: "legal", weight: 10, score: 3, note: "Regulasi PPIU stabil (demo)" },
  ] });
  await db.stockOpname.create({ data: {
    tenantId: tenant.id, warehouseId: gudangJkt.id, number: "OPN-2026-0001",
    opnameAt: D("2026-12-18"), status: "posted", note: "Opname gudang Jakarta oleh tim ops (demo)",
    createdByName: ops.name,
    lines: { create: [{ itemId: invSeragam.id, qtySystem: 54, qtyCounted: 52, diff: -2 }] },
  } });
  await db.stockMovement.create({ data: { tenantId: tenant.id, itemId: invSeragam.id, kind: "PENYESUAIAN", qty: -2, balanceAfter: 52, warehouseId: gudangJkt.id, refType: "StockOpname", refId: "OPN-2026-0001", note: "Opname: sistem 54 → fisik 52 (2 rusak, demo)", actorName: ops.name, occurredAt: D("2026-12-18T15:00:00") } });
  await db.inventoryItem.update({ where: { id: invSeragam.id }, data: { qtyOnHand: 52 } });

  // Readiness rooming kini terisi penuh oleh seed — selaras keadaan data.
  await db.readinessCheck.updateMany({
    where: { departureId: deps[0].id, checkCode: "rooming" },
    data: { status: "ready", notes: `Rooming list terisi penuh via modul Rooming (Batch 7): ${paxRooming.length} jamaah, kamar quad + 2 bus.` },
  });

  // ===== Batch 8 — Usulan perubahan struktur menunggu approval (ADR-034) =====
  // Demo: FINANCE mengusulkan AG-004 (tiered) masuk rantai L1 di bawah AG-001.
  // Status tetap "menunggu" — konten nyata untuk halaman struktur + uji RBAC approval.
  await db.commissionChangeRequest.create({ data: {
    tenantId: tenant.id, agentId: agentTiered.id, uplineAgentId: agents[0].id,
    level: 1, bps: 40, note: "Usulan demo Batch 8: AG-004 masuk rantai L1 di bawah Cahaya Madinah",
    status: "menunggu", requestedByUserId: finance.id, requestedByName: finance.name, requestedByRole: "FINANCE",
  } });

  // ===== Batch 10 — SaaS Tenant Ops (ADR-044): katalog paket + langganan berversi =====
  const planBasic = await db.subscriptionPlan.create({ data: {
    code: "BASIC", name: "Basic", monthlyPriceAmount: 499_000,
    maxUsers: 5, maxBookingsPerMonth: 30, maxStorageMb: 512,
    note: "Paket awal satu cabang — kuota terbatas, semua mesin inti tetap aktif",
  } });
  await db.subscriptionPlan.create({ data: {
    code: "PRO", name: "Pro", monthlyPriceAmount: 1_499_000,
    maxUsers: 15, maxBookingsPerMonth: 150, maxStorageMb: 5_120,
    note: "Paket operasional penuh — HRIS, pengadaan, CRM aktivitas",
  } });
  await db.subscriptionPlan.create({ data: {
    code: "ENTERPRISE", name: "Enterprise", monthlyPriceAmount: 4_999_000,
    maxUsers: 50, maxBookingsPerMonth: 1_000, maxStorageMb: 51_200,
    note: "Multi-cabang — komisi strukturen 3 level + perencanaan tahunan",
  } });
  // Riwayat berversi: paket Basic lama ditutup, Pro aktif (perubahan paket Batch 10)
  await db.tenantSubscription.create({ data: {
    tenantId: tenant.id, planCode: planBasic.code, status: "cancelled",
    startedAt: D("2026-01-01"), periodEndAt: D("2026-12-31"), endedAt: D("2026-08-01"),
    note: "Riwayat: naik paket ke Pro — baris lama ditutup, tidak pernah diubah",
    changedByName: "H. Ridwan Abdullah", changedByRole: "DIREKTUR",
  } });
  await db.tenantSubscription.create({ data: {
    tenantId: tenant.id, planCode: "PRO", status: "active",
    startedAt: D("2026-08-01"), periodEndAt: D("2027-07-31"),
    note: "Paket operasional penuh — aktivasi Batch 10 (demo)",
    changedByName: "H. Ridwan Abdullah", changedByRole: "DIREKTUR",
  } });
  void planBasic;

  // Batch 11 — rantai hash untuk seluruh audit seed (sebelumnya legacy tanpa hash):
  // entryNo + prevHash + hash dihitung ulang urut waktu — halaman audit demo kini
  // menampilkan rantai UTUH, dan arsip seed-2026-12 mengunci snapshotnya.
  {
    const { createHash } = await import("crypto");
    const semua = await db.auditEvent.findMany({ where: { tenantId: tenant.id }, orderBy: [{ occurredAt: "asc" }, { id: "asc" }] });
    let prevHash = "GENESIS";
    let entryNo = 0;
    for (const e of semua) {
      entryNo += 1;
      const kanonik = [
        "mhutu-audit-v1", tenant.id, entryNo, prevHash,
        e.actorName, e.actorRole, e.actionCode, e.subjectType,
        e.subjectId ?? "", e.summary, e.correlationId,
        e.occurredAt.toISOString(), e.meta ?? "",
      ].join("|");
      const hash = createHash("sha256").update(kanonik).digest("hex");
      await db.auditEvent.update({ where: { id: e.id }, data: { entryNo, prevHash, hash } });
      prevHash = hash;
    }
  }

  // Batch 11 (ADR-048) — arsip audit demo: SNAPSHOT rantai seed tenant demo ke
  // AuditArchive (audit events sendiri TIDAK disentuh). Payload + sha256 + jangkar
  // rantai membuat keutuhan rentang terverifikasi mandiri di luar DB hidup.
  const seedEvents = await db.auditEvent.findMany({ where: { tenantId: tenant.id, hash: { not: null } }, orderBy: { entryNo: "asc" } });
  if (seedEvents.length > 0) {
    const payload = seedEvents.map((e) => ({ entryNo: e.entryNo, occurredAt: e.occurredAt.toISOString(), actorName: e.actorName, actorRole: e.actorRole, actionCode: e.actionCode, subjectType: e.subjectType, subjectId: e.subjectId, summary: e.summary, prevHash: e.prevHash, hash: e.hash }));
    await db.auditArchive.create({ data: {
      tenantId: tenant.id,
      label: "seed-2026-12",
      firstEntryNo: seedEvents[0].entryNo ?? 1,
      lastEntryNo: seedEvents[seedEvents.length - 1].entryNo ?? seedEvents.length,
      eventCount: seedEvents.length,
      lastHash: seedEvents[seedEvents.length - 1].hash ?? "",
      payloadSha256: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
      createdBy: "seed",
    } });
  }

  console.log("Seed selesai:", {
    users: users.length, leads: leads.length, pilgrims: pilgrims.length,
    bookings: 10, departures: 6, packages: packages.length,
    jurnal: jrn, vault: 3, notifikasi: 8, komisi: 2, refund: 2, tier: 3,
    kebijakan: 5, pemasok: 4, po: 7, kasus: 3,
    config: 6, onboarding: 6, inventaris: 4, kit: 6, kurs: 3, fee: 4, sop: 4,
    survei: 5, bagasi: bp2611.length + 1, broadcast: 2, manifest: mRows.length + " baris v1",
    struktur: 3, rooming: paxRooming.length + " jamaah UMR-0101", usulanStruktur: 1,
    "batch9": { gudang: 2, opname: 1, poBaris: 2, gr: 1, fakturPemasok: 2, aset: 3, deprRun: 1,
      karyawan: 4, presensi: 3, cuti: 1, kandidat: 3, payrollDraft: 1, aktivitas: 3, rencana: 2, lensa: 6 },
    "batch10": { paket: 3, langganan: 2 },
  });
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });
