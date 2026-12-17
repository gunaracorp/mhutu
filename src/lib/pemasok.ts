// ===== Batch 4.5 — ENGINE 5.4: Supplier Reliability Engine =====
// Skor SLA hanya dari catatan pemenuhan/dispute TERDOKUMENTASI (bukan opini) —
// sesuai blueprint §5.4: "SLA score only from documented deliveries, disputes and sample size".
// Deterministik dan dapat diuji (lihat scripts/verify-batch45.mjs).

export type OrderLike = {
  supplierId: number;
  status: string; // dipesan | dikonfirmasi | terpenuhi | bermasalah | dibatalkan
  promisedAt: Date | null;
  fulfilledAt: Date | null;
  amount: number; // dalam mata uang pesanan
  rateToIdr: number;
};

export type SupplierLike = {
  id: number;
  displayName: string;
  category: string;
  status: string;
};

export type SlaScore = {
  totalOrder: number;
  fulfilled: number;
  disputed: number;
  onTime: number;
  onTimeRate: number | null; // null bila sampel tidak memadai
  slaScore: number | null; // 0-100, null bila sampel < MIN_SAMPLE
  sampleNote: string;
};

const MIN_SAMPLE = 3; // ambang sampel minimum — hindari skor dari 1-2 kejadian

export function hitungSla(orders: OrderLike[]): SlaScore {
  const aktif = orders.filter((o) => o.status !== "dibatalkan");
  const fulfilled = aktif.filter((o) => o.status === "terpenuhi");
  const disputed = aktif.filter((o) => o.status === "bermasalah");
  const onTime = fulfilled.filter((o) => o.promisedAt && o.fulfilledAt && o.fulfilledAt <= o.promisedAt);

  const sampelPenilaian = fulfilled.length + disputed.length; // hanya kejadian selesai yang dinilai
  const cukup = sampelPenilaian >= MIN_SAMPLE;
  const onTimeRate = fulfilled.length > 0 ? onTime.length / fulfilled.length : null;
  const slaScore = cukup ? (fulfilled.length / sampelPenilaian) * 100 : null;

  return {
    totalOrder: aktif.length,
    fulfilled: fulfilled.length,
    disputed: disputed.length,
    onTime: onTime.length,
    onTimeRate,
    slaScore,
    sampleNote: cukup
      ? `sampel ${sampelPenilaian} pemenuhan terdokumentasi`
      : `sampel ${sampelPenilaian} < ${MIN_SAMPLE} — skor ditahan (belum representatif)`,
  };
}

// Konsentrasi risiko: pangsa nilai komitmen (IDR) per pemasok dari total pesanan aktif.
export function konsentrasiRisiko(
  orders: OrderLike[],
  suppliers: SupplierLike[]
): Array<{ supplier: SupplierLike; nilaiIdr: number; pangsaPct: number; bermasalah: number }> {
  const nilaiPer = new Map<number, number>();
  let total = 0;
  for (const o of orders) {
    if (o.status === "dibatalkan" || o.status === "terpenuhi") continue;
    const idr = o.amount * o.rateToIdr;
    nilaiPer.set(o.supplierId, (nilaiPer.get(o.supplierId) ?? 0) + idr);
    total += idr;
  }
  return suppliers
    .map((s) => ({
      supplier: s,
      nilaiIdr: nilaiPer.get(s.id) ?? 0,
      pangsaPct: total > 0 ? ((nilaiPer.get(s.id) ?? 0) / total) * 100 : 0,
      bermasalah: orders.filter((o) => o.supplierId === s.id && o.status === "bermasalah").length,
    }))
    .filter((x) => x.nilaiIdr > 0)
    .sort((a, b) => b.nilaiIdr - a.nilaiIdr);
}

// Simulasi "what-if" blueprint §5.2: bila pemasok X terlambat N hari, pesanan mana yang
// menjadi kritis terhadap tenggat keberangkatan?
export function simulasiKeterlambatan(
  orders: Array<OrderLike & { number: string; departureDate: Date | null; departureCode: string | null }>,
  supplierId: number,
  delayHari: number,
  today: Date
): Array<{ number: string; departureCode: string | null; tanggalBaru: Date | null; kritis: boolean; alasan: string }> {
  return orders
    .filter((o) => o.supplierId === supplierId && o.status !== "dibatalkan" && o.status !== "terpenuhi")
    .map((o) => {
      const basis = o.promisedAt ?? today;
      const tanggalBaru = new Date(basis.getTime() + delayHari * 24 * 60 * 60 * 1000);
      const kritis = o.departureDate ? tanggalBaru >= o.departureDate : false;
      return {
        number: o.number,
        departureCode: o.departureCode,
        tanggalBaru,
        kritis,
        alasan: kritis
          ? "pemenuhan tertunda menyentuh/melampaui tanggal keberangkatan"
          : o.departureDate
            ? `masih ${Math.max(0, Math.ceil((o.departureDate.getTime() - tanggalBaru.getTime()) / 86400000))} hari sebelum keberangkatan`
            : "keberangkatan belum ditautkan",
      };
    });
}

export const TRANSISI_SUPPLIER_ORDER: Record<string, string[]> = {
  dipesan: ["dikonfirmasi", "dibatalkan"],
  dikonfirmasi: ["terpenuhi", "bermasalah", "dibatalkan"],
  bermasalah: ["terpenuhi", "dibatalkan"],
  terpenuhi: [],
  dibatalkan: [],
};
