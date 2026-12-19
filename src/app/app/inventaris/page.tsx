import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { label } from "@/lib/state";
import { hitungReadiness } from "@/lib/inventaris";
import { catatMovement, simpanKit, tambahItem, tambahGudang, transferStok, postingOpname } from "./actions";

export const metadata = { title: "Inventaris" };

export default async function InventarisPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("inventaris");
  const { err, ok } = await searchParams;
  const now = new Date();

  const [items, , departures] = await Promise.all([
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
    qty: "Qty tidak boleh nol/negatif.",
    sku_ada: "SKU sudah terdaftar pada tenant ini.",
    kode_ada: "Kode gudang sudah terdaftar.",
    saldo_negatif: "Ditolak: pengeluaran melebihi stok tersedia (kartu stok tidak boleh negatif).",
    kind_tidak_dikenal: "Jenis movement tidak dikenal.",
    item_tidak_ditemukan: "Item tidak ditemukan pada tenant aktif.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
    gudang_tidak_aktif: "Gudang tidak ditemukan/tidak aktif.",
    transfer_isi: "Transfer: pilih item, qty > 0, dan dua gudang berbeda.",
    transfer_gagal: "Transfer ditolak (saldo asal kurang / gudang tidak sah).",
    tanpa_baris: "Opname tanpa satu pun item dihitung.",
    opname_gagal: "Posting opname ditolak — cek input fisik.",
  };

  // Batch 9 (ADR-040) — gudang & saldo per gudang (dari movement, tanpa denormalisasi ganda)
  const warehouses = await db.warehouse.findMany({ where: { tenantId: user.tenantId }, orderBy: { code: "asc" } });
  const semuaMovement = await db.stockMovement.findMany({
    where: { tenantId: user.tenantId },
    select: { itemId: true, qty: true, warehouseId: true, kind: true },
  });
  const saldoPerGudang = warehouses.map((w) => {
    const perItem = new Map<number, number>();
    for (const m of semuaMovement) {
      if (m.warehouseId === w.id) perItem.set(m.itemId, (perItem.get(m.itemId) ?? 0) + m.qty);
    }
    return { gudang: w, perItem, total: [...perItem.values()].reduce((s, q) => s + q, 0) };
  });
  const tanpaGudang = [...semuaMovement].filter((m) => m.warehouseId === null).reduce((s, m) => s + m.qty, 0);

  const opnames = await db.stockOpname.findMany({
    where: { tenantId: user.tenantId },
    include: { warehouse: { select: { name: true } }, lines: { where: { diff: { not: 0 } } } },
    orderBy: { opnameAt: "desc" },
    take: 8,
  });

  return (
    <>
      <PageHeader
        title="Inventaris & Kesiapan Kit"
        desc="Kartu stok APPEND-ONLY: koreksi salah catat = movement penyesuaian berikutnya, bukan edit (F015). Readiness kit per keberangkatan dihitung deterministik (F016)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}
      {ok ? <div className="mb-5"><Alert kind="success">{`${ok} diposting — tercatat di audit trail dengan movemen append-only.`}</Alert></div> : null}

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

      {/* ===== Batch 9 (ADR-040): Multi-gudang, transfer & opname ===== */}
      <Card className="mt-6">
        <CardHeader
          title="Gudang & saldo per lokasi (ADR-040)"
          desc={`Saldo per gudang = Σ movement bertanda gudang itu (tanpa denormalisasi ganda). Movement tanpa gudang (legacy): ${tanpaGudang} unit — tetap dihitung di saldo global.`}
        />
        <div className="grid gap-4 px-5 pb-4 sm:grid-cols-2 lg:grid-cols-3">
          {saldoPerGudang.map(({ gudang, total }) => (
            <div key={gudang.id} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-sm font-bold text-navy-950">{gudang.code} — {gudang.name}</p>
              <p className="mt-1 text-xs text-slate-500">Total unit (Σ semua item): <b className="text-navy-950">{total}</b></p>
              <p className="text-[11px] text-slate-500">
                {items.filter((it) => (saldoPerGudang.find((s) => s.gudang.id === gudang.id)?.perItem.get(it.id) ?? 0) > 0).slice(0, 4).map((it) => {
                  const sal = saldoPerGudang.find((s) => s.gudang.id === gudang.id)!.perItem.get(it.id) ?? 0;
                  return `${it.sku}: ${sal}`;
                }).join(" · ") || "belum ada movement"}
              </p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 border-t border-slate-100 px-5 py-4 lg:grid-cols-3">
          <form action={tambahGudang} className="grid gap-2 rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">+ Gudang baru</p>
            <input name="code" className="input text-xs" placeholder="Kode cth. GDG-JKT" required />
            <input name="name" className="input text-xs" placeholder="Nama gudang" required />
            <button type="submit" className="btn-ghost btn-sm">Daftarkan gudang</button>
          </form>
          {warehouses.length >= 2 ? (
            <form action={transferStok} className="grid gap-2 rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Transfer antar gudang</p>
              <select name="itemId" className="input text-xs" aria-label="Item transfer">
                {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name} (global {it.qtyOnHand})</option>)}
              </select>
              <div className="flex gap-2">
                <select name="fromWarehouseId" className="input text-xs" aria-label="Gudang asal">
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} (asal)</option>)}
                </select>
                <select name="toWarehouseId" className="input text-xs" aria-label="Gudang tujuan">
                  {warehouses.map((w, i) => <option key={w.id} value={w.id} defaultChecked={i === 1}>{w.code} (tujuan)</option>)}
                </select>
              </div>
              <input name="qty" type="number" min={1} className="input text-xs" placeholder="Qty" required />
              <button type="submit" className="btn-emerald btn-sm">Transfer</button>
            </form>
          ) : null}
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Saran pembelian (reorder)</p>
            {items.filter((it) => it.qtyOnHand <= it.reorderPoint).length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Semua item di atas titik pesan.</p>
            ) : (
              <ul className="mt-2 space-y-1">
                {items.filter((it) => it.qtyOnHand <= it.reorderPoint).slice(0, 6).map((it) => (
                  <li key={it.id} className="text-xs text-slate-600"><b className="text-rose-700">{it.sku}</b> {it.name} — saldo {it.qtyOnHand} ≤ reorder {it.reorderPoint}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Stock opname */}
        <details className="border-t border-slate-100 px-5 py-4">
          <summary className="cursor-pointer text-sm font-bold text-navy-900">+ Stock opname (hitung fisik → penyesuaian append-only)</summary>
          <form action={postingOpname} className="mt-4 grid gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="label" htmlFor="opn-wh">Gudang (opsional)</label>
                <select id="opn-wh" name="warehouseId" className="input !w-48 text-xs">
                  <option value="0">— tanpa gudang (global) —</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="opn-date">Tanggal opname</label>
                <input id="opn-date" name="opnameAt" type="date" className="input !w-40 text-xs" defaultValue={new Date().toISOString().slice(0, 10)} />
              </div>
              <div>
                <label className="label" htmlFor="opn-note">Catatan</label>
                <input id="opn-note" name="note" className="input !w-56 text-xs" placeholder="Tim hitung, kondisi" />
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((it) => {
                const saldoGudang = saldoPerGudang.map((s) => s.perItem.get(it.id) ?? 0);
                return (
                  <div key={it.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-xs"><b className="font-mono">{it.sku}</b> {it.name}</span>
                    <span className="text-[10px] text-slate-400">sistem {it.qtyOnHand}</span>
                    <input name={`count_${it.id}`} type="number" min={0} className="input !w-20 !px-2 !py-1 text-xs" placeholder="fisik" aria-label={`Hitung fisik ${it.name}`} />
                    <input type="hidden" value={saldoGudang.reduce((s, q) => s + q, 0)} />
                  </div>
                );
              })}
            </div>
            <button type="submit" className="btn-primary btn-sm w-fit">Posting opname</button>
            <p className="text-[11px] text-slate-500">Baris dibiarkan kosong = item tidak dihitung (dilewati). Selisih hanya menimbulkan movement PENYESUAIAN — saldo lama tidak pernah diedit.</p>
          </form>
        </details>

        {opnames.length > 0 ? (
          <div className="border-t border-slate-100 px-5 py-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Opname terakhir</p>
            {opnames.map((o) => (
              <p key={o.id} className="text-xs text-slate-600">
                <b className="font-mono">{o.number}</b> {tanggal(o.opnameAt)} · {o.warehouse?.name ?? "global"} · {o.lines.length} penyesuaian{o.lines.length > 0 ? ` (${o.lines.slice(0, 3).map((l) => `${l.itemId}: ${l.qtySystem}→${l.qtyCounted}`).join(", ")}${o.lines.length > 3 ? ", ..." : ""})` : ""}
              </p>
            ))}
          </div>
        ) : null}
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
