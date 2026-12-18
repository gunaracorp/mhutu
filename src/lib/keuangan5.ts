// F011/F012/F014 — Keuangan Batch 5: revaluasi kurs, deteksi anomali, fee settlement.
// Semua fungsi MURNI (deterministik) — dipakai server actions + verify script.

// ===== F011 — Revaluasi eksposur valas =====
// Eksposur = PO berstatus dipesan/dikonfirmasi (belum terpenuhi/batal).
// ratePrev = rata-rata tertimbang kurs lock; selisih = exposureFx × (rateNew − ratePrev).
// Positif => rugi kurs (DR Beban Selisih Kurs), negatif => laba kurs (CR).
export function hitungRevaluasi(
  orders: { currency: string; amount: number; rateToIdr: number; status: string }[],
  rateNew: number
): { exposureFx: number; ratePrev: number; gainLossAmount: number } | null {
  const terbuka = orders.filter((o) => o.currency !== "IDR" && ["dipesan", "dikonfirmasi"].includes(o.status));
  if (terbuka.length === 0) return null;
  const exposureFx = terbuka.reduce((s, o) => s + o.amount, 0);
  // rata-rata tertimbang kurs lock per unit
  const ratePrev = Math.round(
    terbuka.reduce((s, o) => s + o.amount * o.rateToIdr, 0) / exposureFx
  );
  const gainLossAmount = exposureFx * (rateNew - ratePrev); // +rugi, −laba
  return { exposureFx, ratePrev, gainLossAmount };
}

export const AKUN_SELSIH_KURS = { code: "1-4500", name: "Selisih Kurs Belum Terealisasi" };
export const AKUN_BEBAAN_KURS = { code: "5-2100", name: "Beban Selisih Kurs" };
export const AKUN_PENDAPATAN_KURS = { code: "4-2100", name: "Pendapatan Selisih Kurs" };

// ===== F012 — Deteksi anomali deterministik =====
// A1 DUP_PEMBAYARAN: satu booking menerima ≥2 receipt NON-reversed dengan jumlah sama
//    dalam jendela hari (default dari config batas_anomali_pembayaran).
// A2 REF_DUPLIKAT: providerRef sama dipakai ≥2 receipt berbeda (non-reversed).
export type AnomaliHasil = {
  kind: string;
  refType: string;
  refId: string;
  detail: string;
  severity: string;
};

export function deteksiAnomali(
  receipts: {
    id: number;
    number: string;
    bookingId: number;
    amount: number;
    providerRef: string | null;
    channel: string;
    receivedAt: Date;
    verificationStatus: string;
  }[],
  jendelaHari: number
): AnomaliHasil[] {
  const hasil: AnomaliHasil[] = [];
  const aktif = receipts.filter((r) => r.verificationStatus !== "reversed" && r.verificationStatus !== "exception");

  // A2 — providerRef duplikat
  const byRef = new Map<string, typeof aktif>();
  for (const r of aktif) {
    if (!r.providerRef) continue;
    const list = byRef.get(r.providerRef) ?? [];
    list.push(r);
    byRef.set(r.providerRef, list);
  }
  for (const [ref, list] of byRef) {
    if (list.length >= 2) {
      hasil.push({
        kind: "REF_DUPLIKAT",
        refType: "Receipt",
        refId: list.map((r) => r.number).join(", "),
        detail: `providerRef ${ref} dipakai ${list.length} penerimaan (${list.map((r) => r.number).join(", ")})`,
        severity: "tinggi",
      });
    }
  }

  // A1 — pembayaran ganda per booking dalam jendela waktu
  const byBooking = new Map<number, typeof aktif>();
  for (const r of aktif) {
    const list = byBooking.get(r.bookingId) ?? [];
    list.push(r);
    byBooking.set(r.bookingId, list);
  }
  const jendelaMs = jendelaHari * 24 * 60 * 60 * 1000;
  for (const [bookingId, list] of byBooking) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.amount !== b.amount) continue;
        if (Math.abs(a.receivedAt.getTime() - b.receivedAt.getTime()) > jendelaMs) continue;
        hasil.push({
          kind: "DUP_PEMBAYARAN",
          refType: "Receipt",
          refId: `${a.number}, ${b.number}`,
          detail: `Booking #${bookingId}: RCP ${a.number} & ${b.number} sama-sama Rp${a.amount.toLocaleString("id-ID")} dalam ${jendelaHari} hari`,
          severity: "sedang",
        });
      }
    }
  }
  return hasil;
}

// ===== F014 — Fee kanal & settlement =====
// Net = bruto − (bruto × feeBps/10000) − fixedFee. Pembulatan: integer rupiah.
export function hitungFee(
  bruto: number,
  fee: { feeBps: number; fixedFeeAmount: number } | null
): { feeAmount: number; net: number } {
  if (!fee) return { feeAmount: 0, net: bruto };
  const feeAmount = Math.round((bruto * fee.feeBps) / 10000) + fee.fixedFeeAmount;
  return { feeAmount, net: bruto - feeAmount };
}
