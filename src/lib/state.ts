// State machine domain — transisi hanya boleh lewat fungsi di sini (lihat docs/DECISION_LOG.md ADR-01)
export const LEAD_TRANSITIONS: Record<string, string[]> = {
  baru: ["dihubungi", "hilang"],
  dihubungi: ["kualifikasi", "hilang"],
  kualifikasi: ["konversi", "hilang"],
  konversi: [],
  hilang: [],
};

export const BOOKING_TRANSITIONS: Record<string, string[]> = {
  draft: ["pending_payment", "cancelled"],
  pending_payment: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  cancelled: [],
  completed: [],
};

export const INVOICE_TRANSITIONS: Record<string, string[]> = {
  draft: ["issued", "void"],
  issued: ["void"],
  partially_paid: ["paid"],
  paid: [],
  overdue: ["paid", "void"],
  void: [],
};

export const RECEIPT_TRANSITIONS: Record<string, string[]> = {
  pending_reconciliation: ["reconciled", "exception"],
  exception: ["reconciled", "reversed"],
  reconciled: ["reversed"],
  reversed: [],
};

// Batch 3 — status komisi & refund; Batch 4 — refund approval multi-level (ADR-011):
// DIREKTUR menyetujui L1, FINANCE menyetujui L2, FINANCE memproses dana keluar.
export const COMMISSION_TRANSITIONS: Record<string, string[]> = {
  accrued: ["paid", "cancelled"],
  paid: [],
  cancelled: [],
};

export const REFUND_TRANSITIONS: Record<string, string[]> = {
  pending: ["approved_l1", "cancelled"],
  approved_l1: ["approved_l2", "cancelled"],
  approved_l2: ["processed"],
  processed: [],
  cancelled: [],
};

export const DEPARTURE_TRANSITIONS: Record<string, string[]> = {
  draft: ["open", "closed"],
  open: ["closed", "departed"],
  closed: ["open"],
  departed: ["completed"],
  completed: [],
};

// Batch 4.5 — Kasus (Evidence & Case Management, ADR-015):
// penutupan kasus (ditutup) wajib menyertakan resolusi — divalidasi di actions.
export const CASE_TRANSITIONS: Record<string, string[]> = {
  terbuka: ["ditangani", "eskalasi", "ditutup"],
  ditangani: ["eskalasi", "selesai"],
  eskalasi: ["ditangani", "selesai"],
  selesai: ["ditutup"],
  ditutup: [],
};

export function canTransition(map: Record<string, string[]>, from: string, to: string): boolean {
  return (map[from] ?? []).includes(to);
}

// Label Indonesia untuk semua status
export const LABEL: Record<string, string> = {
  // lead
  baru: "Baru", dihubungi: "Dihubungi", kualifikasi: "Kualifikasi", konversi: "Konversi", hilang: "Hilang",
  // booking
  draft: "Draft", pending_payment: "Menunggu Pembayaran", confirmed: "Dikonfirmasi", cancelled: "Dibatalkan", completed: "Selesai",
  // invoice
  issued: "Diterbitkan", partially_paid: "Dibayar Sebagian", paid: "Lunas", overdue: "Jatuh Tempo", void: "Dibatalkan (void)",
  // receipt
  pending_reconciliation: "Menunggu Rekonsiliasi", reconciled: "Terekonsiliasi", exception: "Eksepsi", reversed: "Direversal",
  // readiness / checklist
  unknown: "Belum Diketahui", ready: "Siap", at_risk: "Berisiko", blocked: "Terblokir",
  // dokumen
  belum_ada: "Belum Ada", diajukan: "Diajukan", terverifikasi: "Terverifikasi", ditolak: "Ditolak",
  // brankas dokumen
  tersimpan: "Tersimpan", diblokir: "Diblokir",
  // jurnal
  posted: "Terposting", OPENING: "Saldo Awal", AUTO_INVOICE: "Otomatis (Invoice)", AUTO_RECEIPT: "Otomatis (Penerimaan)", AUTO_COMMISSION: "Otomatis (Akrual Komisi)", COMMISSION_PAYOUT: "Payout Komisi", REFUND: "Refund Dana", REVERSAL: "Pembalik", MANUAL: "Manual",
  // komisi (Batch 3)
  accrued: "Akrual — Belum Dibayar",
  // refund (Batch 3 + Batch 4 ADR-011)
  approved_l1: "Disetujui Direktur (L1)",
  approved_l2: "Disetujui Finance (L2)",
  full: "Refund Penuh",
  partial: "Refund Parsial",
  tiered: "Tingkatan Bertingkat",
  // refund (Batch 3)
  processed: "Diproses",
  // outbox
  processing: "Diproses", delivered: "Terkirim", dead_letter: "Dead Letter",
  // umum
  open: "Buka", closed: "Tutup", departed: "Berangkat", active: "Aktif", trial: "Uji Coba",
  suspended: "Ditangguhkan", published: "Dipublikasikan", archived: "Diarsipkan", aktif: "Aktif",
  terbuka: "Terbuka", selesai: "Selesai", masa_tenggang: "Masa Tenggang", kedaluwarsa: "Kedaluwarsa",
  ikut: "Ikut", batal: "Batal", dewasa: "Dewasa", anak: "Anak", bayi: "Bayi", disetujui: "Disetujui", ditarik: "Ditarik",
  arsip: "Arsip", granted: "Disetujui", withdrawn: "Ditarik", draft_invoice: "Draft",
  // Batch 4.5 — kasus
  ditangani: "Ditangani", eskalasi: "Eskalasi", ditutup: "Ditutup",
  // Batch 4.5 — prioritas kasus
  rendah: "Rendah", sedang: "Sedang", tinggi: "Tinggi", kritis: "Kritis",
  // Batch 4.5 — pemasok
  dipesan: "Dipesan", dikonfirmasi: "Dikonfirmasi", terpenuhi: "Terpenuhi", bermasalah: "Bermasalah",
  // Batch 4.5 — kebijakan
  berlaku: "Berlaku", akan_berlaku: "Akan Berlaku", perlu_review: "Perlu Review", dicabut: "Dicabut",
  // Batch 4.5 — kebijakan status simpan
  review: "Perlu Review",
};

export function label(s: string | null | undefined): string {
  if (!s) return "—";
  return LABEL[s] ?? s;
}

// Warna badge per status (Tailwind classes)
const TONE: Record<string, string> = {
  baru: "bg-sky-100 text-sky-800 ring-sky-200",
  dihubungi: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  kualifikasi: "bg-violet-100 text-violet-800 ring-violet-200",
  konversi: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  hilang: "bg-slate-200 text-slate-700 ring-slate-300",
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  pending_payment: "bg-amber-100 text-amber-800 ring-amber-200",
  confirmed: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  cancelled: "bg-rose-100 text-rose-700 ring-rose-200",
  completed: "bg-pine-100 text-pine-800 ring-pine-200",
  issued: "bg-sky-100 text-sky-800 ring-sky-200",
  partially_paid: "bg-amber-100 text-amber-800 ring-amber-200",
  paid: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  overdue: "bg-rose-100 text-rose-700 ring-rose-200",
  void: "bg-slate-200 text-slate-600 ring-slate-300",
  pending_reconciliation: "bg-amber-100 text-amber-800 ring-amber-200",
  reconciled: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  exception: "bg-rose-100 text-rose-700 ring-rose-200",
  reversed: "bg-slate-200 text-slate-600 ring-slate-300",
  unknown: "bg-slate-100 text-slate-600 ring-slate-200",
  ready: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  at_risk: "bg-amber-100 text-amber-800 ring-amber-200",
  blocked: "bg-rose-100 text-rose-700 ring-rose-200",
  belum_ada: "bg-slate-100 text-slate-600 ring-slate-200",
  diajukan: "bg-amber-100 text-amber-800 ring-amber-200",
  terverifikasi: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  ditolak: "bg-rose-100 text-rose-700 ring-rose-200",
  tersimpan: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  diblokir: "bg-rose-100 text-rose-700 ring-rose-200",
  posted: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  OPENING: "bg-pine-100 text-pine-800 ring-pine-200",
  AUTO_INVOICE: "bg-sky-100 text-sky-800 ring-sky-200",
  AUTO_RECEIPT: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  AUTO_COMMISSION: "bg-violet-100 text-violet-800 ring-violet-200",
  COMMISSION_PAYOUT: "bg-pine-100 text-pine-800 ring-pine-200",
  REFUND: "bg-rose-100 text-rose-700 ring-rose-200",
  REVERSAL: "bg-rose-100 text-rose-700 ring-rose-200",
  MANUAL: "bg-slate-100 text-slate-700 ring-slate-200",
  accrued: "bg-amber-100 text-amber-800 ring-amber-200",
  approved_l1: "bg-sky-100 text-sky-800 ring-sky-200",
  approved_l2: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  processed: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  processing: "bg-sky-100 text-sky-800 ring-sky-200",
  delivered: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  dead_letter: "bg-rose-100 text-rose-700 ring-rose-200",
  pending: "bg-amber-100 text-amber-800 ring-amber-200",
  open: "bg-sky-100 text-sky-800 ring-sky-200",
  closed: "bg-slate-200 text-slate-600 ring-slate-300",
  departed: "bg-indigo-100 text-indigo-800 ring-indigo-200",
  aktif: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  terbuka: "bg-amber-100 text-amber-800 ring-amber-200",
  selesai: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  // Batch 4.5 — kasus & prioritas
  ditangani: "bg-sky-100 text-sky-800 ring-sky-200",
  eskalasi: "bg-violet-100 text-violet-800 ring-violet-200",
  ditutup: "bg-slate-200 text-slate-600 ring-slate-300",
  rendah: "bg-slate-100 text-slate-600 ring-slate-200",
  sedang: "bg-sky-100 text-sky-800 ring-sky-200",
  tinggi: "bg-amber-100 text-amber-800 ring-amber-200",
  kritis: "bg-rose-100 text-rose-700 ring-rose-200",
  // Batch 4.5 — pemasok & kebijakan
  dipesan: "bg-slate-100 text-slate-700 ring-slate-200",
  dikonfirmasi: "bg-sky-100 text-sky-800 ring-sky-200",
  terpenuhi: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  bermasalah: "bg-rose-100 text-rose-700 ring-rose-200",
  berlaku: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  akan_berlaku: "bg-sky-100 text-sky-800 ring-sky-200",
  perlu_review: "bg-amber-100 text-amber-800 ring-amber-200",
  dicabut: "bg-slate-200 text-slate-600 ring-slate-300",
  kedaluwarsa: "bg-rose-100 text-rose-700 ring-rose-200",
};

export function tone(s: string | null | undefined): string {
  if (!s) return "bg-slate-100 text-slate-600 ring-slate-200";
  return TONE[s] ?? "bg-slate-100 text-slate-700 ring-slate-200";
}

// Keputusan gate readiness — mengikuti model dokumen blueprint (hard blocker mengalahkan persentase)
export function readinessDecision(checks: { status: string; isHardBlocker: boolean }[]): {
  code: "dilarang" | "terblokir" | "belum_siap" | "siap";
  label: string;
  tone: string;
} {
  const hardBlocked = checks.some((c) => c.isHardBlocker && c.status === "blocked");
  if (hardBlocked) return { code: "dilarang", label: "Dilarang Release", tone: "bg-rose-100 text-rose-800 ring-rose-300" };
  if (checks.some((c) => c.status === "blocked")) return { code: "terblokir", label: "Terblokir", tone: "bg-rose-100 text-rose-800 ring-rose-300" };
  if (checks.some((c) => c.status === "at_risk" || c.status === "unknown"))
    return { code: "belum_siap", label: "Belum Siap", tone: "bg-amber-100 text-amber-900 ring-amber-300" };
  return { code: "siap", label: "Siap Berangkat", tone: "bg-emerald-100 text-emerald-800 ring-emerald-300" };
}

// ============================================================================
// Batch 5 — status mesin domain tambahan
// ============================================================================

// F026 — rantai kustodi bagasi (append-only, urutan wajib):
// dicetak → di_scan_masuk → dimuat → diserahterima; hilang dari status mana pun.
export const BAG_TRANSITIONS: Record<string, string[]> = {
  dicetak: ["di_scan_masuk", "hilang"],
  di_scan_masuk: ["dimuat", "hilang"],
  dimuat: ["diserahterima", "hilang"],
  diserahterima: [],
  hilang: [],
};

// F046 — SOP: draft → efektif → dicabut; revisi baru selalu draft.
export const SOP_TRANSITIONS: Record<string, string[]> = {
  draft: ["efektif"],
  efektif: ["dicabut"],
  dicabut: [],
};

// F045 — broadcast: draf → terjadwal → terkirim; dibatalkan dari draf/terjadwal.
export const BROADCAST_TRANSITIONS: Record<string, string[]> = {
  draf: ["terjadwal", "terkirim", "dibatalkan"],
  terjadwal: ["terkirim", "dibatalkan"],
  terkirim: [],
  dibatalkan: [],
};

// F048 — usulan tindakan: diusulkan → disetujui (L: DIREKTUR) → dieksekusi; atau ditolak.
export const ACTION_TRANSITIONS: Record<string, string[]> = {
  diusulkan: ["disetujui", "ditolak"],
  disetujui: ["dieksekusi"],
  dieksekusi: [],
  ditolak: [],
};

// F012 — anomali: terbuka → ditinjau → diabaikan (keputusan manusia tercatat).
export const ANOMALY_TRANSITIONS: Record<string, string[]> = {
  terbuka: ["ditinjau", "diabaikan"],
  ditinjau: ["diabaikan"],
  diabaikan: [],
};

LABEL["dicetak"] = "Dicetak";
LABEL["di_scan_masuk"] = "Scan Masuk";
LABEL["dimuat"] = "Dimuat";
LABEL["diserahterima"] = "Serah Terima";
LABEL["hilang"] = "Hilang";
LABEL["efektif"] = "Efektif";
LABEL["terjadwal"] = "Terjadwal";
LABEL["terkirim"] = "Terkirim";
LABEL["diusulkan"] = "Diusulkan";
LABEL["ditinjau"] = "Ditinjau";
LABEL["diabaikan"] = "Diabaikan";
LABEL["PEMBELIAN"] = "Pembelian";
LABEL["PENGELUARAN"] = "Pengeluaran";
LABEL["PENGEMBALIAN"] = "Pengembalian";
LABEL["PENYESUAIAN"] = "Penyesuaian";
LABEL["SCAN_MASUK"] = "Scan Masuk";
LABEL["MUAT"] = "Muat";
LABEL["SERAH"] = "Serah";
LABEL["DUP_PEMBAYARAN"] = "Pembayaran Ganda";
LABEL["REF_DUPLIKAT"] = "Ref Provider Duplikat";
LABEL["KURS_LOMPAT"] = "Lompatan Kurs";
LABEL["info"] = "Info";
LABEL["draf"] = "Draf";
LABEL["superseded"] = "Digantikan Versi Baru";
