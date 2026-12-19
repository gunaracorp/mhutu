// ===== Batch 10 (ADR-044) — Langganan SaaS & kuota tenant (P22) =====
// Fungsi murni (mirror-able): status langganan efektif, metering vs kuota,
// guard kuota booking. Semua bobot/kuota EKSPLISIT di katalog paket —
// tidak ada kuota tersembunyi di kode produksi.

export type Kuota = {
  maxUsers: number;
  maxBookingsPerMonth: number;
  maxStorageMb: number;
};

export type PlanBaris = {
  code: string;
  name: string;
  monthlyPriceAmount: number;
  maxUsers: number;
  maxBookingsPerMonth: number;
  maxStorageMb: number;
  isActive: boolean;
};

export type LanggananBaris = {
  planCode: string;
  status: string; // active | past_due | cancelled
  startedAt: Date;
  periodEndAt: Date;
  endedAt: Date | null;
};

export type Pemakaian = {
  users: number;
  bookingsBulanIni: number;
  storageMb: number;
};

// Pilih langganan efektif: baris aktif (endedAt == null) dengan startedAt terbaru.
// Deterministik — sama hasilnya di server dan di uji mirror.
export function langgananEfektif(rows: LanggananBaris[], now: Date): LanggananBaris | null {
  const kandidat = rows
    .filter((r) => r.endedAt == null && r.startedAt.getTime() <= now.getTime())
    .sort(
      (a, b) =>
        b.startedAt.getTime() - a.startedAt.getTime() ||
        (b.periodEndAt.getTime() - a.periodEndAt.getTime())
    );
  return kandidat[0] ?? null;
}

// Guard kuota booking: bulan berjalan (dari awal bulan tanggal now) + permintaan baru
// tidak boleh melebihi kuota paket. Cancelled tidak dihitung (tidak memakan kuota).
export function awalBulan(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
}

export function bolehBooking(usage: Pemakaian, kuota: Kuota, permintaan: number): boolean {
  if (permintaan <= 0) return false;
  return usage.bookingsBulanIni + permintaan <= kuota.maxBookingsPerMonth;
}

// Metering vs kuota → status per dimensi: aman (<80%), hampir (80–100%), lebih (>100%).
// Persentase 80/100 TERBUKA — bukan ambang rahasia.
export function pemakaianVsKuota(usage: Pemakaian, kuota: Kuota): Array<{
  key: string;
  label: string;
  terpakai: number;
  kuota: number;
  pct: number;
  status: "aman" | "hampir" | "lebih";
}> {
  const dims: Array<{ key: string; label: string; terpakai: number; kuota: number }> = [
    { key: "users", label: "Pengguna", terpakai: usage.users, kuota: kuota.maxUsers },
    { key: "bookings", label: "Booking / bulan", terpakai: usage.bookingsBulanIni, kuota: kuota.maxBookingsPerMonth },
    { key: "storage", label: "Penyimpanan (MB)", terpakai: usage.storageMb, kuota: kuota.maxStorageMb },
  ];
  return dims.map((d) => {
    const pct = d.kuota > 0 ? Math.min(999, Math.round((d.terpakai / d.kuota) * 100)) : 0;
    const status: "aman" | "hampir" | "lebih" = pct > 100 ? "lebih" : pct >= 80 ? "hampir" : "aman";
    return { ...d, pct, status };
  });
}

// Paket turunan yang sah untuk perubahan (naik/turun bebas — keputusan tenant;
// yang dijaga sistem adalah: paket tujuan harus isActive).
export function paketTujuanSah(plan: PlanBaris | null): boolean {
  return plan != null && plan.isActive;
}
