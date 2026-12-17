// ===== Batch 4.5 — ENGINE 5.3 (bagian): Proyeksi Kas 13 Minggu =====
// Deterministik: inflow = sisa tagihan invoice aktif per jatuh tempo;
// outflow = komitmen pesanan pemasok (non-batal) per tanggal janji, dikonversi kurs lock.
// Dana titipan jamaah di-flag terpisah dari kas operasi sesuai blueprint §5.3.
import { rupiah } from "@/lib/format";

export type InvoiceLike = { totalAmount: number; dueAt: Date | null; status: string };
export type ReceiptAllocLike = { amount: number; verificationStatus: string };
export type OrderLike = { amount: number; rateToIdr: number; promisedAt: Date | null; status: string };

export type WeekBucket = {
  label: string; // "W1 · 22–28 Des"
  mulai: Date;
  inflowIdr: number;
  outflowIdr: number;
  netIdr: number;
  cumulativeIdr: number;
};

export function sisaPiutangInvoice(inv: InvoiceLike, allocations: ReceiptAllocLike[]): number {
  if (!["issued", "partially_paid", "overdue"].includes(inv.status)) return 0;
  const terbayar = allocations.filter((a) => a.verificationStatus !== "reversed").reduce((s, a) => s + a.amount, 0);
  return Math.max(0, inv.totalAmount - terbayar);
}

export function mingguMulai(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7; // Senin = 0
  x.setDate(x.getDate() - day);
  return x;
}

export function proyeksiKas(
  today: Date,
  invoices: Array<InvoiceLike & { allocations: ReceiptAllocLike[] }>,
  orders: OrderLike[],
  saldoKasAwal: number,
  jumlahMinggu = 13
): { weeks: WeekBucket[]; totalInflow: number; totalOutflow: number; saldoAkhir: number; asumsi: string[] } {
  const start = mingguMulai(today);
  const weeks: WeekBucket[] = [];
  let cumulative = saldoKasAwal;
  let totalInflow = 0;
  let totalOutflow = 0;

  for (let i = 0; i < jumlahMinggu; i++) {
    const mulai = new Date(start.getTime() + i * 7 * 86400000);
    const akhir = new Date(mulai.getTime() + 7 * 86400000);

    const inflow = invoices.reduce((s, inv) => {
      if (!inv.dueAt) return s;
      const due = new Date(inv.dueAt);
      return s + (due >= mulai && due < akhir ? sisaPiutangInvoice(inv, inv.allocations) : 0);
    }, 0);

    const outflow = orders.reduce((s, o) => {
      if (o.status === "dibatalkan" || o.status === "terpenuhi" || !o.promisedAt) return s;
      const p = new Date(o.promisedAt);
      return s + (p >= mulai && p < akhir ? o.amount * o.rateToIdr : 0);
    }, 0);

    cumulative += inflow - outflow;
    totalInflow += inflow;
    totalOutflow += outflow;

    const fmt = (d: Date) => d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    weeks.push({
      label: `W${i + 1} · ${fmt(mulai)}–${fmt(new Date(akhir.getTime() - 86400000))}`,
      mulai,
      inflowIdr: inflow,
      outflowIdr: outflow,
      netIdr: inflow - outflow,
      cumulativeIdr: cumulative,
    });
  }

  const asumsi = [
    "Inflow = sisa invoice aktif (issued/partially_paid/overdue) jatuh tempo pada minggu bersangkutan; alokasi receipt yang direversal tidak dihitung.",
    "Outflow = pesanan pemasok aktif pada tanggal janji pemenuhan, dikonversi kurs lock saat pesanan dibuat (bukan kurs hari ini).",
    "Saldo awal = kas operasi saja; dana titipan jamaah tidak ikut diproyeksikan (wajib terpisah sesuai kebijakan akuntansi).",
    "Proyeksi adalah alat bantu rencana — bukan janji arus kas; keputusan tetap pada manusia berwenang.",
  ];

  return { weeks, totalInflow, totalOutflow, saldoAkhir: cumulative, asumsi };
}

export function formatJuta(n: number): string {
  return rupiah(n);
}
