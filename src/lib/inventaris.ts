// F015/F016 — Inventaris: kartu stok APPEND-ONLY + readiness forecast deterministik.
// Invariant: qtyOnHand == Σ qty StockMovement(item). Diverifikasi verify-batch5.
import type { Prisma } from "@prisma/client";

type Db = Prisma.TransactionClient;

export const KIND_MASUK = ["PEMBELIAN", "PENGEMBALIAN", "TRANSFER_IN"];
export const KIND_KELUAR = ["PENGELUARAN", "TRANSFER_OUT"];

// Terapkan movement — WAJIB dipanggil DI DALAM $transaction pemanggil sehingga
// baris movement + update qtyOnHand atomik. Saldo negatif ditolak.
export async function terapkanMovement(
  db: Db,
  data: {
    tenantId: number;
    itemId: number;
    kind: string;
    qty: number;
    warehouseId?: number | null; // Batch 9 (ADR-040)
    refType?: string | null;
    refId?: string | null;
    note?: string | null;
    actorName: string;
  }
): Promise<{ ok: boolean; reason?: string; balanceAfter?: number }> {
  const item = await db.inventoryItem.findFirst({
    where: { id: data.itemId, tenantId: data.tenantId },
  });
  if (!item) return { ok: false, reason: "item_tidak_ditemukan" };
  if (!["PEMBELIAN", "PENGELUARAN", "PENGEMBALIAN", "PENYESUAIAN", "TRANSFER_OUT", "TRANSFER_IN"].includes(data.kind)) {
    return { ok: false, reason: "kind_tidak_dikenal" };
  }
  if (data.qty === 0) return { ok: false, reason: "qty_nol" };
  if (data.warehouseId != null) {
    const wh = await db.warehouse.findFirst({ where: { id: data.warehouseId, tenantId: data.tenantId } });
    if (!wh || !wh.active) return { ok: false, reason: "gudang_tidak_aktif" };
  }
  const balanceAfter = item.qtyOnHand + data.qty;
  if (balanceAfter < 0) return { ok: false, reason: "saldo_negatif" };

  await db.stockMovement.create({
    data: {
      tenantId: data.tenantId,
      itemId: data.itemId,
      kind: data.kind,
      qty: data.qty,
      balanceAfter,
      warehouseId: data.warehouseId ?? null,
      refType: data.refType ?? null,
      refId: data.refId ?? null,
      note: data.note ?? null,
      actorName: data.actorName,
    },
  });
  await db.inventoryItem.update({ where: { id: item.id }, data: { qtyOnHand: balanceAfter } });
  return { ok: true, balanceAfter };
}

// F016 — Readiness kit per keberangkatan: kebutuhan = qtyPerPilgrim × jamaah terkonfirmasi (ikut).
// Deterministik — hasil sama di halaman, di export, dan di script verifikasi.
export function kebutuhanKit(
  reqs: { itemId: number; qtyPerPilgrim: number }[],
  pilgrimCount: number
): Map<number, number> {
  const out = new Map<number, number>();
  for (const r of reqs) out.set(r.itemId, r.qtyPerPilgrim * pilgrimCount);
  return out;
}

export type KitReadinessRow = {
  itemId: number;
  sku: string;
  name: string;
  unit: string;
  qtyOnHand: number;
  dibutuhkan: number;
  selisih: number; // negatif = kekurangan
  siap: boolean;
};

export function hitungReadiness(
  items: { id: number; sku: string; name: string; unit: string; qtyOnHand: number }[],
  reqs: { itemId: number; qtyPerPilgrim: number }[],
  pilgrimCount: number
): KitReadinessRow[] {
  const kebutuhan = kebutuhanKit(reqs, pilgrimCount);
  return items.map((it) => {
    const dibutuhkan = kebutuhan.get(it.id) ?? 0;
    const selisih = it.qtyOnHand - dibutuhkan;
    return {
      itemId: it.id,
      sku: it.sku,
      name: it.name,
      unit: it.unit,
      qtyOnHand: it.qtyOnHand,
      dibutuhkan,
      selisih,
      siap: selisih >= 0,
    };
  });
}
