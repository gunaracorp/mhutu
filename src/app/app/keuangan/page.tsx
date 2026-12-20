import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { label } from "@/lib/state";
import { hitungRevaluasi, deteksiAnomali, hitungFee } from "@/lib/keuangan5";
import { catatPembayaran, prosesReceipt, voidInvoice, ajukanRefund, setujuiRefundL1, setujuiRefundL2, prosesRefund, batalkanRefund, catatKurs, jalankanRevaluasi, jalankanAnomali, putuskanAnomali } from "./actions";

export const metadata = { title: "Keuangan" };

const CHANNELS = [
  { v: "transfer_bca", l: "Transfer BCA" },
  { v: "va_mandiri", l: "VA Mandiri" },
  { v: "tunai", l: "Tunai (kwitansi)" },
  { v: "gateway", l: "Payment Gateway" },
];

export default async function KeuanganPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; sisa?: string }>;
}) {
  const user = await requireUser("keuangan");
  const { err, sisa } = await searchParams;

  const [invoices, receipts, refunds, poValas, fxRates, feeSchedules, anomalyFlags, revaluationRuns, allReceipts] = await Promise.all([
    db.invoice.findMany({
      where: { tenantId: user.tenantId },
      include: { booking: { include: { departure: { include: { package: true } } } }, receipts: { include: { allocations: true } } },
      orderBy: { id: "desc" },
    }),
    db.receipt.findMany({
      where: { tenantId: user.tenantId },
      include: { booking: true, invoice: true },
      orderBy: { id: "desc" },
    }),
    db.refund.findMany({
      where: { tenantId: user.tenantId },
      include: { booking: true, receipt: true },
      orderBy: { id: "desc" },
    }),
    db.supplierOrder.findMany({
      where: { tenantId: user.tenantId, currency: { not: "IDR" }, status: { in: ["dipesan", "dikonfirmasi"] } },
      include: { supplier: true },
    }),
    db.fxRate.findMany({ where: { tenantId: user.tenantId }, orderBy: [{ asOf: "desc" }, { id: "desc" }] }),
    db.feeSchedule.findMany({ where: { tenantId: user.tenantId }, orderBy: { channel: "asc" } }),
    db.anomalyFlag.findMany({ where: { tenantId: user.tenantId }, orderBy: { detectedAt: "desc" }, take: 12 }),
    db.revaluationRun.findMany({ where: { tenantId: user.tenantId }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.receipt.findMany({
      where: { tenantId: user.tenantId },
      select: { id: true, number: true, bookingId: true, amount: true, providerRef: true, channel: true, receivedAt: true, verificationStatus: true },
    }),
  ]);

  const totalTagihan = invoices.filter((i) => ["issued", "partially_paid", "overdue", "paid"].includes(i.status)).reduce((s, i) => s + i.totalAmount, 0);
  const totalTerekonsiliasi = receipts.filter((r) => r.verificationStatus === "reconciled").reduce((s, r) => s + r.amount, 0);
  const piutang = invoices
    .filter((i) => ["issued", "partially_paid", "overdue"].includes(i.status))
    .reduce((s, i) => s + (i.totalAmount - i.receipts.filter((r) => r.verificationStatus !== "reversed").reduce((s2, r) => s2 + r.allocations.reduce((s3, a) => s3 + a.amount, 0), 0)), 0);

  // F011 — pratinjau revaluasi per mata uang (deterministik)
  const pratinjauReval = ["SAR", "USD"].map((cur) => {
    const orders = poValas.filter((o) => o.currency === cur).map((o) => ({ currency: cur, amount: o.amount, rateToIdr: o.rateToIdr, status: o.status }));
    const kursTerbaru = fxRates.find((f) => f.currency === cur);
    const hitung = kursTerbaru ? hitungRevaluasi(orders, kursTerbaru.rateToIdr) : null;
    return { currency: cur, kursTerbaru: kursTerbaru ?? null, hitung, poCount: orders.length };
  });

  // F012 — pratinjau deteksi anomali (belum disimpan — disimpan lewat aksi)
  const anomaliPratinjau = deteksiAnomali(allReceipts, 7);
  const kunciAnomaliAda = new Set(anomalyFlags.filter((f) => f.status !== "diabaikan").map((f) => `${f.kind}|${f.refId}`));

  const pesanErr: Record<string, string> = {
    amount: "Nominal pembayaran harus di atas nol.",
    lunas: "Invoice sudah lunas — tidak ada sisa yang dapat dialokasikan.",
    lebih: `Nominal melebihi sisa tagihan${sisa ? ` (sisa: ${rupiah(Number(sisa))})` : ""}. Pembayaran berlebih masuk alur overpayment di Fase 2.`,
    transisi: "Transisi status tidak sah menurut state machine.",
    ada_bukti: "Tidak dapat di-void: masih ada bukti pembayaran aktif. Lakukan reversal terlebih dahulu.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
    refund_alasan: "Alasan refund wajib diisi untuk bukti proses.",
    refund_status: "Refund hanya dapat diajukan/diproses atas penerimaan yang terekonsiliasi.",
    refund_ada: "Sudah ada permintaan refund dalam pipeline persetujuan untuk bukti pembayaran ini.",
    refund_nominal: "Nominal refund parsial harus di atas nol.",
    refund_lebih: `Nominal refund melebihi sisa refundable${sisa ? ` (sisa: ${rupiah(Number(sisa))})` : ""}.`,
    refund_parsial_ada: `Refund penuh tidak dapat diajukan: sudah ada refund parsial yang diproses. Gunakan refund parsial untuk sisa${sisa ? ` ${rupiah(Number(sisa))}` : ""}.`,
    refund_peran: "Persetujuan/proses refund dijaga peran: L1 khusus Direktur, L2 & proses khusus Finance.",
    anomali_peran: "Modul revaluasi & anomali terbatas untuk Direktur dan Finance.",
    kurs_kosong: "Catat kurs terbaru terlebih dahulu sebelum revaluasi.",
    reval_nihil: "Tidak ada eksposur terbuka untuk mata uang tersebut (atau selisih kurs nol).",
  };

  return (
    <>
      <PageHeader
        title="Keuangan & Rekonsiliasi"
        desc="MHUTU mencatat bukti dan alokasi — bukan penampung dana. Dana mengalir di rekening eksternal tenant; sistem menjaga ketertelusuran."
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total tagihan aktif" value={rupiah(totalTagihan)} sub={`${invoices.filter((i) => i.status !== "void" && i.status !== "draft").length} invoice`} icon={<Icon name="uang" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Penerimaan terekonsiliasi" value={rupiah(totalTerekonsiliasi)} sub="Terverifikasi di rekening eksternal" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Piutang berjalan" value={rupiah(piutang)} sub="Tagihan - alokasi aktif" icon={<Icon name="jam" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Eksepsi rekonsiliasi" value={receipts.filter((r) => r.verificationStatus === "exception").length} sub="Perlu pemeriksaan manual" icon={<Icon name="bahaya" className="h-5 w-5" />} accent="rose" />
      </div>

      {/* Invoice */}
      <Card className="mt-6">
        <CardHeader
          title="Invoice"
          desc="State machine: draft → diterbitkan → dibayar sebagian → lunas (atau jatuh tempo / void). Alokasi tidak pernah melebihi sisa tagihan."
        />
        {invoices.length === 0 ? (
          <EmptyState title="Belum ada invoice" desc="Terbitkan invoice dari halaman Booking." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Invoice</th><th>Booking</th><th>Jatuh tempo</th><th className="text-right">Total</th><th className="text-right">Terbayar</th><th>Status</th><th className="text-right">Catat pembayaran</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => {
                  const terbayar = i.receipts.filter((r) => r.verificationStatus !== "reversed").reduce((s, r) => s + r.allocations.reduce((s2, a) => s2 + a.amount, 0), 0);
                  const sisa = i.totalAmount - terbayar;
                  const bisaBayar = ["issued", "partially_paid", "overdue"].includes(i.status);
                  const bisaVoid = ["draft", "issued", "overdue"].includes(i.status);
                  return (
                    <tr key={i.id}>
                      <td>
                        <p className="font-mono text-xs font-bold text-pine-900">{i.number}</p>
                        <p className="text-[11px] text-slate-400">terbit {tanggal(i.issuedAt)}</p>
                      </td>
                      <td>
                        <p className="font-mono text-xs font-bold text-pine-700">{i.booking.code}</p>
                        <p className="text-[11px] text-slate-500">{i.booking.departure.code}</p>
                      </td>
                      <td className={`text-xs font-semibold ${i.status === "overdue" ? "text-rose-600" : "text-slate-600"}`}>{tanggal(i.dueAt)}</td>
                      <td className="text-right text-xs font-bold">{rupiah(i.totalAmount)}</td>
                      <td className="text-right text-xs font-semibold text-emerald-700">{rupiah(terbayar)}</td>
                      <td>
                        <Badge s={i.status} />
                        {i.receipts.filter((r) => r.verificationStatus === "exception").length > 0 ? (
                          <span className="mt-1 block text-[10px] font-bold text-rose-600">{i.receipts.filter((r) => r.verificationStatus === "exception").length} eksepsi</span>
                        ) : null}
                      </td>
                      <td>
                        {bisaBayar ? (
                          <form action={catatPembayaran} className="flex flex-wrap items-center justify-end gap-1.5">
                            <input type="hidden" name="invoiceId" value={i.id} />
                            <input name="amount" inputMode="numeric" placeholder={String(sisa)} className="input !w-32 !py-1.5 !text-xs" aria-label={`Nominal pembayaran ${i.number}`} />
                            <select name="channel" className="input !w-28 !py-1.5 !text-xs" aria-label={`Kanal pembayaran ${i.number}`}>
                              {CHANNELS.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}
                            </select>
                            <input name="providerRef" placeholder="ref bank" className="input !w-24 !py-1.5 !text-xs" aria-label={`Referensi bank ${i.number}`} />
                            <button type="submit" className="btn-primary btn-sm">Catat</button>
                          </form>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            {bisaVoid ? (
                              <form action={voidInvoice} className="flex items-center gap-1">
                                <input type="hidden" name="invoiceId" value={i.id} />
                                <input name="alasan" placeholder="alasan void…" className="input !w-28 !py-1 !text-xs" aria-label={`Alasan void ${i.number}`} />
                                <button type="submit" className="btn-danger btn-sm">Void</button>
                              </form>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Receipts */}
      <Card className="mt-6">
        <CardHeader
          title="Bukti pembayaran (receipt) & rekonsiliasi"
          desc="Setiap bukti = bukti dana di rekening eksternal. Rekonsiliasi = verifikasi cocok dengan mutasi. Eksepsi menunggu pemeriksaan; reversal menarik alokasi."
        />
        {receipts.length === 0 ? (
          <EmptyState title="Belum ada bukti pembayaran" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Receipt</th><th>Booking / Invoice</th><th>Kanal</th><th className="text-right">Nominal</th><th>Diterima</th><th>Status</th><th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((r) => {
                  const bolehProses = ["pending_reconciliation", "exception", "reconciled"].includes(r.verificationStatus);
                  return (
                    <tr key={r.id}>
                      <td>
                        <p className="font-mono text-xs font-bold text-pine-900">{r.number}</p>
                        {r.providerRef ? <p className="text-[10px] font-mono text-slate-400">{r.providerRef}</p> : null}
                      </td>
                      <td>
                        <p className="font-mono text-xs font-bold text-pine-700">{r.booking.code}</p>
                        {r.invoice ? <p className="text-[11px] text-slate-500">{r.invoice.number}</p> : <p className="text-[11px] text-slate-400">tanpa invoice</p>}
                      </td>
                      <td className="text-xs">{label(r.channel) === r.channel ? CHANNELS.find((c) => c.v === r.channel)?.l ?? r.channel : r.channel}</td>
                      <td className="text-right text-xs font-bold">{rupiah(r.amount)}</td>
                      <td className="text-xs text-slate-600">{tanggal(r.receivedAt)}</td>
                      <td>
                        <Badge s={r.verificationStatus} />
                        {r.note ? <p className="mt-1 max-w-[200px] text-[10px] italic text-rose-600">{r.note}</p> : null}
                      </td>
                      <td>
                        {bolehProses ? (
                          <form action={prosesReceipt} className="flex flex-wrap items-center justify-end gap-1.5">
                            <input type="hidden" name="receiptId" value={r.id} />
                            <input name="catatan" placeholder="catatan…" className="input !w-28 !py-1 !text-xs" aria-label={`Catatan proses ${r.number}`} />
                            {["pending_reconciliation", "exception"].includes(r.verificationStatus) ? (
                              <>
                                <button type="submit" name="next" value="reconciled" className="btn-emerald btn-sm">Rekonsiliasi</button>
                                <button type="submit" name="next" value="exception" className="btn-danger btn-sm">Eksepsi</button>
                              </>
                            ) : (
                              <button type="submit" name="next" value="reversed" className="btn-danger btn-sm">Reversal</button>
                            )}
                          </form>
                        ) : (
                          <span className="text-[11px] text-slate-400">Status final</span>
                        )}
                        {r.verificationStatus === "reconciled" ? (
                          <div className="mt-1.5 flex flex-col items-end gap-1.5">
                            <form action={ajukanRefund} className="flex flex-wrap items-center justify-end gap-1.5">
                              <input type="hidden" name="receiptId" value={r.id} />
                              <input type="hidden" name="kind" value="partial" />
                              <input name="amount" inputMode="numeric" placeholder="nominal parsial…" className="input !w-28 !py-1 !text-xs" aria-label={`Nominal refund parsial ${r.number}`} />
                              <input name="cicilanNo" type="number" min={1} placeholder="cicilan ke" className="input !w-16 !py-1 !text-xs" aria-label={`Cicilan ke ${r.number}`} />
                              <span className="text-[10px] text-slate-400">/</span>
                              <input name="cicilanTotal" type="number" min={1} placeholder="total" className="input !w-14 !py-1 !text-xs" aria-label={`Total cicilan ${r.number}`} />
                              <input name="alasan" placeholder="alasan refund…" className="input !w-28 !py-1 !text-xs" aria-label={`Alasan refund parsial ${r.number}`} />
                              <button type="submit" className="btn-ghost btn-sm">Refund Parsial</button>
                            </form>
                            <form action={ajukanRefund} className="flex flex-wrap items-center justify-end gap-1.5">
                              <input type="hidden" name="receiptId" value={r.id} />
                              <input type="hidden" name="kind" value="full" />
                              <input name="alasan" placeholder="alasan refund penuh…" className="input !w-36 !py-1 !text-xs" aria-label={`Alasan refund penuh ${r.number}`} />
                              <button type="submit" className="btn-danger btn-sm">Refund Penuh</button>
                            </form>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Refund (Batch 3 + Batch 4: parsial, cicilan, approval multi-level ADR-011) */}
      <Card className="mt-6">
        <CardHeader
          title="Refund dana — pipeline persetujuan"
          desc="ADR-011: pengajuan → Direktur (L1) → Finance (L2) → Finance proses dana. Refund parsial bisa dicicil; refund penuh membatalkan komisi terkait, refund parsial tidak menyentuh komisi."
        />
        {refunds.length === 0 ? (
          <EmptyState title="Belum ada refund" desc="Ajukan refund dari tabel bukti pembayaran yang terekonsiliasi."
          />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Refund</th><th>Receipt / Booking</th><th>Jenis</th><th className="text-right">Nominal</th><th>Alasan</th><th>Persetujuan</th><th>Status</th><th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {refunds.map((rf) => (
                  <tr key={rf.id}>
                    <td>
                      <p className="font-mono text-xs font-bold text-pine-900">{rf.number}</p>
                      <p className="text-[11px] text-slate-400">diminta {rf.requestedBy}{rf.journalRef ? ` · jurnal ${rf.journalRef}` : ""}</p>
                    </td>
                    <td>
                      <p className="font-mono text-xs font-bold text-pine-700">{rf.receipt.number}</p>
                      <p className="text-[11px] text-slate-500">{rf.booking.code}</p>
                    </td>
                    <td className="text-xs text-slate-600">
                      {rf.kind === "partial" ? (
                        <span className="font-semibold text-amber-700">Parsial · cicilan {rf.installmentNo}/{rf.installmentTotal}</span>
                      ) : (
                        <span className="font-semibold text-rose-700">Penuh</span>
                      )}
                    </td>
                    <td className="text-right text-xs font-bold">{rupiah(rf.amount)}</td>
                    <td className="max-w-[200px] text-xs text-slate-600">{rf.reason}</td>
                    <td className="text-[11px] text-slate-500">
                      <p>L1: {rf.approvedBy1 ? `${rf.approvedBy1} (${tanggal(rf.approvedAt1)})` : "—"}</p>
                      <p>L2: {rf.approvedBy2 ? `${rf.approvedBy2} (${tanggal(rf.approvedAt2)})` : "—"}</p>
                    </td>
                    <td><Badge s={rf.status} /></td>
                    <td>
                      <div className="flex flex-col items-end gap-1.5">
                        {rf.status === "pending" ? (
                          <form action={setujuiRefundL1}>
                            <input type="hidden" name="refundId" value={rf.id} />
                            <button type="submit" className="btn-primary btn-sm">Setujui L1 (Direktur)</button>
                          </form>
                        ) : null}
                        {rf.status === "approved_l1" ? (
                          <form action={setujuiRefundL2}>
                            <input type="hidden" name="refundId" value={rf.id} />
                            <button type="submit" className="btn-primary btn-sm">Setujui L2 (Finance)</button>
                          </form>
                        ) : null}
                        {rf.status === "approved_l2" ? (
                          <form action={prosesRefund}>
                            <input type="hidden" name="refundId" value={rf.id} />
                            <button type="submit" className="btn-emerald btn-sm">Proses Dana</button>
                          </form>
                        ) : null}
                        {["pending", "approved_l1"].includes(rf.status) ? (
                          <form action={batalkanRefund}>
                            <input type="hidden" name="refundId" value={rf.id} />
                            <button type="submit" className="btn-ghost btn-sm">Batalkan</button>
                          </form>
                        ) : null}
                        {rf.status === "processed" ? (
                          <span className="text-[11px] text-slate-400">{tanggal(rf.processedAt)}</span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ===== Batch 5 — F011 Revaluasi kurs ===== */}
      <Card className="mt-6">
        <CardHeader
          title="Revaluasi kurs eksposur pemasok (F011)"
          desc="Selisih kurs atas PO valas terbuka (dipesan/dikonfirmasi) — posting jurnal berimbang: rugi → DR Beban Selisih Kurs, laba → CR Pendapatan Selisih Kurs."
        />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          {pratinjauReval.map((r) => (
            <div key={r.currency} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-pine-950">{r.currency} → IDR</p>
                <p className="text-xs text-slate-500">
                  kurs terbaru: <span className="font-mono font-bold text-pine-900">{r.kursTerbaru ? r.kursTerbaru.rateToIdr.toLocaleString("id-ID") : "—"}</span>
                  {r.kursTerbaru ? <span className="text-slate-400"> ({tanggal(r.kursTerbaru.asOf)})</span> : null}
                </p>
              </div>
              {r.hitung ? (
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <p>Eksposur: <b>{r.hitung.exposureFx.toLocaleString("id-ID")} {r.currency}</b> ({r.poCount} PO terbuka)</p>
                  <p>Kurs lock rata-rata tertimbang: <b>{r.hitung.ratePrev.toLocaleString("id-ID")}</b> → terbaru <b>{r.kursTerbaru?.rateToIdr.toLocaleString("id-ID")}</b></p>
                  <p className={r.hitung.gainLossAmount > 0 ? "font-bold text-rose-700" : "font-bold text-emerald-700"}>
                    {r.hitung.gainLossAmount > 0 ? "Rugi kurs" : "Laba kurs"} (pra-revaluasi): Rp {Math.abs(r.hitung.gainLossAmount).toLocaleString("id-ID")}
                  </p>
                  <form action={jalankanRevaluasi}>
                    <input type="hidden" name="currency" value={r.currency} />
                    <button type="submit" className="btn-primary btn-sm mt-1">Jalankan revaluasi & posting jurnal</button>
                  </form>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-400">Tidak ada PO {r.currency} terbuka — tidak ada yang direvaluasi.</p>
              )}
            </div>
          ))}
        </div>
        <div className="grid gap-3 border-t border-slate-100 px-5 py-4 sm:grid-cols-2">
          <form action={catatKurs} className="flex flex-wrap items-end gap-2">
            <select name="currency" className="input !w-28"><option value="SAR">SAR</option><option value="USD">USD</option></select>
            <input name="rateToIdr" type="number" className="input !w-36" placeholder="IDR / unit" />
            <input name="asOf" type="date" className="input !w-40" />
            <button type="submit" className="btn-ghost btn-sm">Catat kurs</button>
          </form>
          <div className="text-[11px] text-slate-500">
            {revaluationRuns.length === 0 ? "Belum ada revaluasi dijalankan." : revaluationRuns.slice(0, 3).map((rr) => (
              <p key={rr.id}>
                <span className="font-mono font-bold text-pine-900">{rr.journalNumber}</span> — {rr.currency} {rr.exposureFx.toLocaleString("id-ID")} @{rr.ratePrev}→{rr.rateNew} · {rr.gainLossAmount > 0 ? "rugi" : "laba"} Rp {Math.abs(rr.gainLossAmount).toLocaleString("id-ID")}
              </p>
            ))}
          </div>
        </div>
      </Card>

      {/* ===== Batch 5 — F012 Anomali ===== */}
      <Card className="mt-6">
        <CardHeader
          title="Deteksi anomali pembayaran (F012)"
          desc="Aturan deterministik: A1 pembayaran ganda per booking dalam jendela config (default 7 hari) · A2 providerRef dipakai lebih dari satu penerimaan. Bendera bukan vonis — keputusan manusia."
          action={
            <form action={jalankanAnomali}>
              <button type="submit" className="btn-primary btn-sm">Jalankan scan</button>
            </form>
          }
        />
        {anomaliPratinjau.filter((a) => !kunciAnomaliAda.has(`${a.kind}|${a.refId}`)).length > 0 ? (
          <div className="mx-5 mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            {anomaliPratinjau.filter((a) => !kunciAnomaliAda.has(`${a.kind}|${a.refId}`)).length} temuan baru belum tersimpan — jalankan scan untuk mencatat bendera.
          </div>
        ) : null}
        {anomalyFlags.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Belum ada bendera anomali tercatat.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {anomalyFlags.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-600">{label(f.kind)}</span>
                    <Badge s={f.severity} />
                    <Badge s={f.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{f.detail}</p>
                  <p className="text-[10px] text-slate-400">terdeteksi {tanggal(f.detectedAt)}{f.reviewedBy ? ` · diputuskan oleh ${f.reviewedBy}` : ""}</p>
                </div>
                {f.status === "terbuka" ? (
                  <div className="flex gap-2">
                    <form action={putuskanAnomali}>
                      <input type="hidden" name="flagId" value={f.id} /><input type="hidden" name="next" value="ditinjau" />
                      <button type="submit" className="btn-ghost btn-sm">Tandai ditinjau</button>
                    </form>
                    <form action={putuskanAnomali}>
                      <input type="hidden" name="flagId" value={f.id} /><input type="hidden" name="next" value="diabaikan" />
                      <button type="submit" className="btn-ghost btn-sm">Abaikan</button>
                    </form>
                  </div>
                ) : f.status === "ditinjau" ? (
                  <form action={putuskanAnomali}>
                    <input type="hidden" name="flagId" value={f.id} /><input type="hidden" name="next" value="diabaikan" />
                    <button type="submit" className="btn-ghost btn-sm">Abaikan</button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ===== Batch 5 — F014 Fee & settlement ===== */}
      <Card className="mt-6">
        <CardHeader
          title="Fee kanal & net settlement (F014)"
          desc="Simulasi net diterima per kanal: bruto − (bruto × feeBps/10.000) − fee tetap. Setoran bersih ≠ bruto — dipetakan sebelum rekonsiliasi."
        />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
          {(feeSchedules.length > 0 ? feeSchedules : []).map((f) => {
            const simulasi = hitungFee(10_000_000, f);
            return (
              <div key={f.id} className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-bold text-pine-950">{label(f.channel) ?? f.channel}</p>
                <p className="mt-1 text-xs text-slate-500">fee {(f.feeBps / 100).toFixed(2)}% + Rp {f.fixedFeeAmount.toLocaleString("id-ID")}</p>
                <p className="text-[11px] text-slate-400">settlement {f.settlementDays} hari · {f.active ? "aktif" : "nonaktif"}</p>
                <p className="mt-2 text-xs">Simulasi bruto Rp 10 jt → fee <b className="text-rose-700">Rp {simulasi.feeAmount.toLocaleString("id-ID")}</b>, net <b className="text-emerald-700">Rp {simulasi.net.toLocaleString("id-ID")}</b></p>
              </div>
            );
          })}
          {feeSchedules.length === 0 ? (
            <p className="text-xs text-slate-400 sm:col-span-4">Jadwal fee kanal belum diatur — seed Batch 5 mengisi contoh (transfer BCA, VA Mandiri, gateway).</p>
          ) : null}
        </div>
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: alokasi dibatasi sisa tagihan (anti over-allocation), status booking dikonfirmasi hanya setelah
        <b> lunas + terekonsiliasi</b>, eksepsi masuk antrean pemeriksaan, dan reversal menghitung ulang status invoice.
        Batch 4: refund ber-pipeline persetujuan (L1 Direktur → L2 Finance → proses), refund parsial mencicil sisa refundable
        tanpa membatalkan komisi, dan payout komisi memotong PPh 23 ke akun utang pajak — semuanya double-entry (ADR-007/009/010/011).
      </p>
    </>
  );
}
