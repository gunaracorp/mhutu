import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { label } from "@/lib/state";
import { hitungReadiness } from "@/lib/inventaris";
import { catatMovement, simpanKit, tambahItem } from "./actions";

export const metadata = { title: "Inventaris" };

export default async function InventarisPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("inventaris");
  const { err } = await searchParams;
  const now = new Date();

  const [items, movements, departures] = await Promise.all([
    db.inventoryItem.findMany({
      where: { tenantId: user.tenantId, status: "aktif" },
      include: { movements: { orderBy: { occurredAt: "desc" }, take: 5 } },
      orderBy: { sku: "asc" },
    }),
    db.stockMovement.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { occurredAt: "desc" },
      take: 12,
    }),
    db.departure.findMany({
      where: { tenantId: user.tenantId, departureDate: { gte: now }, status: { in: ["draft", "open", "closed"] } },
      include: {
        package: true,
        bookings: { where: { status: "confirmed" }, include: { pilgrims: { where: { status: "ikut" } } } },
        kitRequirements: { include: { item: true } },
      },
      orderBy: { departureDate: "asc" },
    }),
  ]);

  // F016 — readiness per keberangkatan (≤30 hari ditekankan sebagai prioritas)
  const readiness = departures.map((d) => {
    const pilgrimCount = d.bookings.reduce((s, b) => s + b.pilgrims.length, 0);
    const itemsAll = items.map((it) => ({ id: it.id, sku: it.sku, name: it.name, unit: it.unit, qtyOnHand: it.qtyOnHand }));
    const rows = hitungReadiness(
      itemsAll,
      d.kitRequirements.map((k) => ({ itemId: k.itemId, qtyPerPilgrim: k.qtyPerPilgrim })),
      pilgrimCount
    ).filter((r) => r.dibutuhkan > 0);
    const hari = Math.ceil((d.departureDate.getTime() - now.getTime()) / 86400000);
    return {
      departure: d, pilgrimCount, rows, hari,
      kurang: rows.filter((r) => !r.siap),
      dalam30: hari <= 30,
    };
  });

  const nilaiStok = items.reduce((s, it) => s + it.qtyOnHand * it.unitCostAmount, 0);
  const bawahReorder = items.filter((it) => it.qtyOnHand <= it.reorderPoint).length;
  const pesanErr: Record<string, string> = {
    isi: "Lengkapi field yang wajib.",
    qty: "Qty tidak boleh nol.",
    sku_ada: "SKU sudah terdaftar pada tenant ini.",
    saldo_negatif: "Ditolak: pengeluaran melebihi stok tersedia (kartu stok tidak boleh negatif).",
    kind_tidak_dikenal: "Jenis movement tidak dikenal.",
    item_tidak_ditemukan: "Item tidak ditemukan pada tenant aktif.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
  };

  return (
    <>
      <PageHeader
        title="Inventaris & Kesiapan Kit"
        desc="Kartu stok APPEND-ONLY: koreksi salah catat = movement penyesuaian berikutnya, bukan edit (F015). Readiness kit per keberangkatan dihitung deterministik (F016)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="SKU aktif" value={items.length} sub={`${items.reduce((s, i) => s + i.qtyOnHand, 0)} unit total`} icon={<Icon name="inventaris" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Nilai stok (HPP)" value={rupiah(nilaiStok)} sub="qtyOnHand × unitCost" icon={<Icon name="uang" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Di bawah titik pesan" value={bawahReorder} sub="Perlu pembelian" icon={<Icon name="bahaya" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Keberangkatan ≤30 hari" value={readiness.filter((r) => r.dalam30).length} sub="Cek kekurangan kit sekarang" icon={<Icon name="jam" className="h-5 w-5" />} accent="rose" />
      </div>

      {/* Kartu stok */}
      <Card className="mt-6">
        <CardHeader
          title="Kartu stok (append-only)"
          desc="Saldo selalu = Σ movement — diverifikasi otomatis setiap verifikasi Batch 5."
        />
        {items.length === 0 ? (
          <EmptyState title="Belum ada item" desc="Daftarkan item perlengkapan/kit pertama." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>SKU</th><th>Item</th><th className="text-right">Saldo</th><th className="text-right">Reorder</th><th className="text-right">HPP/unit</th><th>Movement terakhir</th><th className="text-right">Catat movement</th></tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="font-mono text-xs font-bold text-navy-900">{it.sku}</td>
                    <td><p className="text-sm font-semibold text-navy-950">{it.name}</p><p className="text-[11px] text-slate-400">{it.unit}</p></td>
                    <td className="text-right">
                      <span className={`text-sm font-bold ${it.qtyOnHand <= it.reorderPoint ? "text-rose-700" : "text-emerald-700"}`}>{it.qtyOnHand}</span>
                    </td>
                    <td className="text-right text-xs text-slate-500">{it.reorderPoint}</td>
                    <td className="text-right text-xs">{rupiah(it.unitCostAmount)}</td>
                    <td className="text-[11px] text-slate-500">
                      {it.movements.length === 0 ? "—" : it.movements.slice(0, 2).map((m) => (
                        <p key={m.id}>{label(m.kind)} {m.qty > 0 ? "+" : ""}{m.qty} → {m.balanceAfter} <span className="text-slate-400">({tanggal(m.occurredAt)})</span></p>
                      ))}
                    </td>
                    <td>
                      <form action={catatMovement} className="flex flex-col items-end gap-1.5">
                        <input type="hidden" name="itemId" value={it.id} />
                        <select name="kind" className="input !py-1 !text-xs w-36">
                          <option value="PEMBELIAN">Pembelian (+)</option>
                          <option value="PENGELUARAN">Pengeluaran (−)</option>
                          <option value="PENGEMBALIAN">Pengembalian (+)</option>
                          <option value="PENYESUAIAN">Penyesuaian (±)</option>
                        </select>
                        <input name="qty" type="number" className="input !py-1 !text-xs w-24" placeholder="qty" />
                        <button type="submit" className="btn-primary btn-sm">Catat</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="border-t border-slate-100 bg-slate-50/50">
          <summary className="cursor-pointer px-5 py-3 text-xs font-bold text-navy-900">+ Daftarkan item baru</summary>
          <form action={tambahItem} className="grid gap-3 px-5 py-4 sm:grid-cols-6">
            <input name="sku" className="input" placeholder="SKU cth. KIT-UMR" />
            <input name="name" className="input sm:col-span-2" placeholder="Nama item cth. Koper 25kg" />
            <select name="category" className="input"><option value="perlengkapan">Perlengkapan</option><option value="kit">Kit</option><option value="merch">Merch</option></select>
            <input name="unit" className="input" placeholder="satuan (pcs)" />
            <input name="reorderPoint" type="number" className="input" placeholder="titik pesan" />
            <input name="unitCostAmount" type="number" className="input sm:col-span-2" placeholder="HPP per unit (Rp)" />
            <button type="submit" className="btn-primary btn-sm sm:col-span-2">Daftarkan item</button>
          </form>
        </details>
      </Card>

      {/* Readiness F016 */}
      {readiness.map((r) => (
        <Card key={r.departure.id} className={`mt-5 ${r.dalam30 && r.kurang.length > 0 ? "ring-2 ring-rose-200" : ""}`}>
          <CardHeader
            title={`${r.departure.code} — ${r.departure.package.name}`}
            desc={`Berangkat ${tanggal(r.departure.departureDate)} (${r.hari} hari lagi) · ${r.pilgrimCount} jamaah terkonfirmasi`}
            action={
              r.rows.length === 0 ? <Badge s="belum_ada" /> :
              r.kurang.length === 0 ? <Badge s="ready" /> : <Badge s="at_risk" />
            }
          />
          {r.rows.length === 0 ? (
            <EmptyState title="Belum ada kebutuhan kit" desc="Atur qtyPerPilgrim per item di bawah." />
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="table-base">
                <thead><tr><th>Item</th><th className="text-right">Stok</th><th className="text-right">Kebutuhan</th><th className="text-right">Selisih</th><th>Status</th></tr></thead>
                <tbody>
                  {r.rows.map((row) => (
                    <tr key={row.itemId}>
                      <td><span className="font-mono text-xs font-bold text-navy-900">{row.sku}</span> <span className="text-sm">{row.name}</span></td>
                      <td className="text-right text-sm">{row.qtyOnHand}</td>
                      <td className="text-right text-sm">{row.dibutuhkan}</td>
                      <td className={`text-right text-sm font-bold ${row.siap ? "text-emerald-700" : "text-rose-700"}`}>{row.selisih >= 0 ? `+${row.selisih}` : row.selisih}</td>
                      <td><Badge s={row.siap ? "ready" : "blocked"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <details className="border-t border-slate-100 bg-slate-50/50">
            <summary className="cursor-pointer px-5 py-3 text-xs font-bold text-navy-900">+ Atur kebutuhan kit per jamaah</summary>
            <form action={simpanKit} className="grid gap-3 px-5 py-4 sm:grid-cols-5">
              <input type="hidden" name="departureId" value={r.departure.id} />
              <select name="itemId" className="input sm:col-span-2">
                {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
              </select>
              <input name="qtyPerPilgrim" type="number" min="1" className="input" defaultValue="1" />
              <button type="submit" className="btn-primary btn-sm sm:col-span-2">Simpan kebutuhan</button>
            </form>
          </details>
        </Card>
      ))}

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: saldo tidak boleh negatif (movement ditolak), qtyOnHand selalu direkonsiliasi dengan Σ movement,
        kebutuhan kit = qtyPerPilgrim × jamaah terkonfirmasi — tanpa perkiraan manual. Kekurangan ≤30 hari keberangkatan
        ditandai ring merah agar pembelian sempat dieksekusi sebelum gate H-7.
      </p>
    </>
  );
}
