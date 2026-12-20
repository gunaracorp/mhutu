// Batch 9 (ADR-039) — Pengadaan closed-loop: PO bergaris → GR → faktur → 3-way match.
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Alert, Badge, EmptyState } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { tambahBarisPo, postingGr, daftarFakturPemasok } from "./actions";

export const metadata = { title: "Pengadaan (PO/GR/3-Way Match)" };

export default async function PengadaanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string; match?: string }>;
}) {
  const user = await requireUser("pengadaan");
  const { err, ok, match } = await searchParams;

  const pos = await db.supplierOrder.findMany({
    where: { tenantId: user.tenantId, status: { in: ["dipesan", "dikonfirmasi", "terpenuhi", "bermasalah"] } },
    include: {
      supplier: { select: { displayName: true } },
      lines: { include: { grLines: { include: { goodsReceipt: { select: { status: true } } } } } },
      goodsReceipts: { orderBy: { receivedAt: "desc" } },
      supplierInvoices: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });

  const suppliers = await db.supplier.findMany({
    where: { tenantId: user.tenantId, status: { not: "hitam_list" } },
    orderBy: { displayName: "asc" },
  });
  const items = await db.inventoryItem.findMany({
    where: { tenantId: user.tenantId, status: "aktif" },
    orderBy: { sku: "asc" },
  });

  const faktur = await db.supplierInvoice.findMany({
    where: { tenantId: user.tenantId },
    include: { supplier: { select: { displayName: true } } },
    orderBy: { createdAt: "desc" },
    take: 15,
  });

  return (
    <>
      <PageHeader
        title="Pengadaan — PO · GR · Three-Way Match"
        desc="Closed-loop ERP: baris PO → penerimaan barang (GR, hard limit kumulatif ≤ qty dipesan) → faktur pemasok bergaris → pencocokan tiga arah PO × GR × faktur dengan toleransi 0. Faktur ter-match baru menimbulkan utang pemasok di jurnal."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "lebih_dari_po" ? "DITOLAK: penerimaan kumulatif melebihi qty dipesan (hard limit server)."
              : err === "baris_asing" ? "DITOLAK: baris faktur merujuk baris PO di luar tenant (perlindungan IDOR)."
              : err === "tanpa_baris" ? "GR tanpa satu pun qty > 0 — tidak ada yang diposting."
              : err === "status_final" ? "PO sudah dibatalkan — tidak dapat diubah."
              : err === "kurs" ? "Kurs konversi wajib > 0 untuk faktur valas tanpa PO."
              : err === "saldo_negatif" ? "Saldo stok tidak sah — movemen ditolak."
              : err === "tidak_ditemukan" ? "Data tidak ditemukan pada tenant aktif (perlindungan IDOR)."
              : "Lengkapi isian terlebih dahulu."}
          </Alert>
        </div>
      ) : null}
      {ok ? (
        <div className="mb-5">
          <Alert kind="success">
            {match ? `${ok} diposting — hasil 3-way match: ${match}.` : `${ok} diposting — tercatat di audit trail.`}
          </Alert>
        </div>
      ) : null}

      {/* ===== Daftar PO + GR ===== */}
      {pos.map((po) => {
        const grTerima = new Map<number, number>();
        for (const line of po.lines) {
          const qty = line.grLines
            .filter((g) => g.goodsReceipt.status === "posted")
            .reduce((s, g) => s + g.qtyReceived, 0);
          grTerima.set(line.id, qty);
        }
        const grKumulatif = po.lines.reduce((s, l) => s + (grTerima.get(l.id) ?? 0) * l.unitPriceAmount, 0);
        const poNilai = po.lines.reduce((s, l) => s + l.qty * l.unitPriceAmount, 0);
        const lengkap = po.lines.length > 0 && po.lines.every((l) => (grTerima.get(l.id) ?? 0) >= l.qty);

        return (
          <Card key={po.id} className="mb-6">
            <CardHeader
              title={`${po.number} — ${po.supplier.displayName}`}
              desc={`${po.serviceDesc} · ${po.currency} ${po.amount.toLocaleString("id-ID")} @ kurs ${po.rateToIdr} · status ${po.status} · janji ${po.promisedAt ? tanggal(po.promisedAt) : "—"}`}
            />
            <div className="overflow-x-auto scrollbar-thin">
              <table className="table-base">
                <thead>
                  <tr><th>#</th><th>Baris</th><th className="text-right">Qty PO</th><th className="text-right">Harga</th><th className="text-right">Diterima (Σ GR)</th><th>Item gudang</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {po.lines.map((l) => {
                    const terima = grTerima.get(l.id) ?? 0;
                    const st = terima >= l.qty ? "penuh" : terima > 0 ? "parsial" : "belum";
                    return (
                      <tr key={l.id}>
                        <td className="font-mono text-xs">#{l.id}</td>
                        <td className="text-sm">{l.description}</td>
                        <td className="text-right text-sm">{l.qty}</td>
                        <td className="text-right text-sm">{l.unitPriceAmount.toLocaleString("id-ID")}</td>
                        <td className="text-right text-sm font-bold">{terima}</td>
                        <td className="text-xs text-slate-600">{l.inventoryItemId ? "ya — masuk stok" : "—"}</td>
                        <td><Badge s={st === "penuh" ? "selesai" : st === "parsial" ? "terbuka" : "draft"} /></td>
                      </tr>
                    );
                  })}
                  {po.lines.length === 0 ? <tr><td colSpan={7} className="text-center text-sm text-slate-500">PO tanpa baris — tambahkan baris di bawah.</td></tr> : null}
                </tbody>
              </table>
            </div>

            {/* GR tercatat */}
            {po.goodsReceipts.length > 0 ? (
              <div className="border-t border-slate-100 px-5 py-3">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">GR tercatat</p>
                <p className="text-xs text-slate-600">
                  {po.goodsReceipts.map((g) => `${g.number} (${tanggal(g.receivedAt)}, ${g.status})`).join(" · ")}
                </p>
              </div>
            ) : null}
            {po.supplierInvoices.length > 0 ? (
              <div className="border-t border-slate-100 px-5 py-3">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Faktur pemasok terhubung</p>
                <p className="text-xs text-slate-600">
                  {po.supplierInvoices.map((f) => `${f.number} — Rp ${f.amount.toLocaleString("id-ID")} — match ${f.matchStatus ?? "?"}`).join(" · ")}
                </p>
              </div>
            ) : null}

            {/* Aksi: baris baru + GR */}
            <details className="border-t border-slate-100 px-5 py-4">
              <summary className="cursor-pointer text-sm font-bold text-pine-900">Aksi: tambah baris PO / posting GR</summary>
              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <form action={tambahBarisPo} className="grid gap-3 sm:grid-cols-2 rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 sm:col-span-2">Baris baru ke PO</p>
                  <input type="hidden" name="orderId" value={po.id} />
                  <input name="description" className="input sm:col-span-2" placeholder="Deskripsi baris *" required />
                  <input name="qty" type="number" min={1} className="input" placeholder="Qty *" required />
                  <input name="unitPriceAmount" type="number" min={0} className="input" placeholder={`Harga satuan (${po.currency})`} required />
                  <select name="inventoryItemId" className="input sm:col-span-2" aria-label={`Item gudang ${po.number}`}>
                    <option value="0">— bukan item gudang (jasa) —</option>
                    {items.map((it) => <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>)}
                  </select>
                  <button type="submit" className="btn-ghost btn-sm sm:col-span-2">Tambah baris</button>
                </form>

                {po.lines.length > 0 ? (
                  <form action={postingGr} className="grid gap-3 rounded-xl border border-slate-200 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Posting GR ({lengkap ? "PO lengkap diterima" : "penerimaan sebagian/parsial sah"})</p>
                    <input type="hidden" name="orderId" value={po.id} />
                    <input name="receivedAt" type="date" className="input" required aria-label={`Tanggal terima ${po.number}`} />
                    <input name="note" className="input" placeholder="Bukti: surat jalan/voucher" />
                    {po.lines.map((l) => {
                      const terima = grTerima.get(l.id) ?? 0;
                      const sisa = Math.max(0, l.qty - terima);
                      return (
                        <div key={l.id} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-xs text-slate-600">{l.description} (sisa {sisa})</span>
                          <input name={`qty_${l.id}`} type="number" min={0} max={sisa} defaultValue={0} className="input !w-24 !px-2 !py-1 text-xs" aria-label={`Qty terima ${l.description}`} />
                        </div>
                      );
                    })}
                    <button type="submit" className="btn-emerald btn-sm">Posting GR</button>
                    <p className="text-[11px] text-slate-500">Movemen PEMBELIAN otomatis utk baris item gudang; kumulatif divalidasi ≤ qty PO.</p>
                  </form>
                ) : null}
              </div>
            </details>
            <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Nilai PO bergaris: {poNilai.toLocaleString("id-ID")} {po.currency} · diterima: {grKumulatif.toLocaleString("id-ID")} {po.currency}
            </div>
          </Card>
        );
      })}
      {pos.length === 0 ? (
        <div className="mb-6"><EmptyState title="Belum ada PO aktif" desc="Buat PO dari modul Pemasok (SLA) — lalu tambahkan baris di sini untuk mengaktifkan 3-way match." /></div>
      ) : null}

      {/* ===== Faktur pemasok baru ===== */}
      <Card className="mb-6">
        <CardHeader title="Daftarkan faktur pemasok" desc="Baris faktur dapat merujuk baris PO (ikan 3-way match) atau tanpa PO (biaya umum — langsung beban). Harga faktur wajib sama dengan PO (toleransi 0)." />
        <form action={daftarFakturPemasok} className="grid gap-4 border-t border-slate-100 px-5 py-5 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="sup-inv-sup">Pemasok *</label>
            <select id="sup-inv-sup" name="supplierId" className="input" required>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.displayName}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sup-inv-num">Nomor faktur (dari pemasok) *</label>
            <input id="sup-inv-num" name="number" className="input" placeholder="INV-SUP-2026-0001" required />
          </div>
          <div>
            <label className="label" htmlFor="sup-inv-order">Rujukan PO</label>
            <select id="sup-inv-order" name="orderId" className="input">
              <option value="0">— tanpa PO (biaya umum) —</option>
              {pos.map((p) => <option key={p.id} value={p.id}>{p.number} — {p.supplier.displayName}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sup-inv-date">Tanggal faktur *</label>
            <input id="sup-inv-date" name="invoiceDate" type="date" className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="sup-inv-due">Jatuh tempo</label>
            <input id="sup-inv-due" name="dueDate" type="date" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="sup-inv-cur">Mata uang / kurs</label>
            <div className="flex gap-2">
              <select id="sup-inv-cur" name="currency" className="input !w-24">
                <option value="IDR">IDR</option>
                <option value="SAR">SAR</option>
                <option value="USD">USD</option>
              </select>
              <input name="rateToIdr" type="number" min={1} className="input" placeholder="Kurs (utk valas tanpa PO)" />
            </div>
          </div>

          <div className="lg:col-span-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Baris faktur (maks 6) — pilih baris PO utk ikt match; kosongkan bila biaya umum</p>
            <div className="grid gap-2">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-12">
                  <select name={`bline_${i}`} className="input sm:col-span-2 text-xs" aria-label={`Baris PO faktur baris ${i + 1}`}>
                    <option value="0">— tanpa PO —</option>
                    {pos.flatMap((p) => p.lines.map((l) => (
                      <option key={l.id} value={l.id}>{p.number} #{l.id} — {l.description}</option>
                    )))}
                  </select>
                  <input name={`bdesc_${i}`} className="input sm:col-span-4 text-xs" placeholder="Deskripsi" aria-label={`Deskripsi faktur baris ${i + 1}`} />
                  <input name={`bqty_${i}`} type="number" min={0} className="input sm:col-span-2 text-xs" placeholder="Qty" aria-label={`Qty faktur baris ${i + 1}`} />
                  <input name={`bprice_${i}`} type="number" min={0} className="input sm:col-span-3 text-xs" placeholder="Harga satuan (IDR)" aria-label={`Harga faktur baris ${i + 1}`} />
                  <span className="hidden sm:block sm:col-span-1 text-[10px] text-slate-400 self-center">#{i + 1}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            <button type="submit" className="btn-primary">Daftarkan faktur + jalankan 3-way match</button>
            <p className="mt-2 text-xs text-slate-500">
              Jurnal otomatis: baris item gudang → DR 1-1500 Persediaan; jasa → DR 5-5100; CR 2-2100 Utang Pemasok.
              Hasil match (match/partial/mismatch) tampil transparan dengan penjelasan per baris.
            </p>
          </div>
        </form>
      </Card>

      {/* ===== Riwayat faktur ===== */}
      <Card>
        <CardHeader title="Faktur pemasok terbaru" desc={`${faktur.length} faktur terakhir`} />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead><tr><th>Faktur</th><th>Sistem</th><th>Pemasok</th><th className="text-right">Total (IDR)</th><th>Match</th><th>Status</th><th>Jatuh tempo</th></tr></thead>
            <tbody>
              {faktur.map((f) => (
                <tr key={f.id}>
                  <td className="font-mono text-xs font-bold text-pine-950">{f.number}</td>
                  <td className="font-mono text-[10px] text-slate-500">{f.note?.match(/Terdaftar sistem ([\w-]+)/)?.[1] ?? "—"}</td>
                  <td className="text-sm">{f.supplier.displayName}</td>
                  <td className="text-right text-sm font-bold">{rupiah(f.amount)}</td>
                  <td>
                    {f.matchStatus ? (
                      <Badge s={f.matchStatus === "match" ? "selesai" : f.matchStatus === "mismatch" ? "ditolak" : "terbuka"} />
                    ) : <span className="text-xs text-slate-400">tanpa PO</span>}
                  </td>
                  <td><Badge s={f.status} /></td>
                  <td className="text-xs text-slate-600">{f.dueDate ? tanggal(f.dueDate) : "—"}</td>
                </tr>
              ))}
              {faktur.length === 0 ? <tr><td colSpan={7} className="text-center text-sm text-slate-500">Belum ada faktur pemasok.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-039): three-way match adalah gerbang Financial Truth untuk utang pemasok — faktur yang
        mendahului bukti terima (GR) atau berbeda harga dari PO ditolak status mismatch (tetap tercatat, TIDAK menimbulkan
        keputusan bayar otomatis). Penerimaan parsial sah (status partial) — sisa menunggu GR berikutnya.
      </p>
    </>
  );
}
