import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon, LinkButton } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { deskripsiMode } from "@/lib/komisi";
import { bayarKomisi, batalkanKomisi } from "./actions";

export const metadata = { title: "Komisi Agen" };

const TAB = [
  { v: "semua", l: "Semua" },
  { v: "accrued", l: "Akrual" },
  { v: "paid", l: "Dibayar" },
  { v: "cancelled", l: "Dibatalkan" },
] as const;

export default async function KomisiPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; status?: string }>;
}) {
  const user = await requireUser("komisi");
  const { err, status } = await searchParams;
  const filter = TAB.some((t) => t.v === status) && status !== "semua" ? status : null;

  const [komisiList, agents] = await Promise.all([
    db.commission.findMany({
      where: { tenantId: user.tenantId, ...(filter ? { status: filter } : {}) },
      include: { agent: true, booking: true, receipt: true },
      orderBy: { id: "desc" },
    }),
    db.agent.findMany({
      where: { tenantId: user.tenantId },
      include: { commissions: true },
      orderBy: { code: "asc" },
    }),
  ]);

  const aktif = komisiList.filter((k) => k.status !== "cancelled");
  const utang = aktif.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0);
  const dibayar = aktif.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0);
  const beban = utang + dibayar;

  const pesanErr: Record<string, string> = {
    transisi: "Transisi status tidak sah menurut state machine.",
    tidak_ditemukan: "Data komisi tidak ditemukan pada tenant aktif.",
  };

  return (
    <>
      <PageHeader
        title="Komisi Agen"
        desc="Akrual otomatis saat penerimaan terekonsiliasi, payout double-entry (DR Utang Komisi / CR Kas). Reversal atau refund receipt otomatis membatalkan komisi beserta jurnalnya."
        action={<LinkButton href="/api/export?jenis=komisi" variant="ghost">Ekspor CSV</LinkButton>}
      />

      {err ? (
        <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Utang komisi (akrual)" value={rupiah(utang)} sub={`${aktif.filter((k) => k.status === "accrued").length} komisi menunggu payout`} icon={<Icon name="komisi" className="h-5 w-5" />} accent="gold" />
        <KpiCard label="Komisi dibayar" value={rupiah(dibayar)} sub="Payout terekonsiliasi via jurnal" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Beban komisi tercatat" value={rupiah(beban)} sub="Akrual + dibayar (5-5200)" icon={<Icon name="chart" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Agen aktif" value={agents.filter((a) => a.status === "aktif").length} sub={`${agents.length} agen terdaftar`} icon={<Icon name="jamaah" className="h-5 w-5" />} accent="rose" />
      </div>

      {/* Ringkasan per agen */}
      <Card className="mt-6">
        <CardHeader
          title="Ringkasan per agen"
          desc="Mode komisi mengikuti konfigurasi agen: persentase dari nilai terekonsiliasi (bps) atau nominal tetap per jamaah."
        />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr>
                <th>Agen</th><th>Mode komisi</th><th className="text-right">Akrual</th><th className="text-right">Dibayar</th><th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => {
                const acc = a.commissions.filter((k) => k.status === "accrued").reduce((s, k) => s + k.amount, 0);
                const paid = a.commissions.filter((k) => k.status === "paid").reduce((s, k) => s + k.amount, 0);
                return (
                  <tr key={a.id}>
                    <td>
                      <p className="text-xs font-bold text-navy-900">{a.displayName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{a.code}</p>
                    </td>
                    <td className="text-xs text-slate-600">{deskripsiMode(a)}{a.status !== "aktif" ? " · nonaktif" : ""}</td>
                    <td className="text-right text-xs font-bold text-amber-700">{rupiah(acc)}</td>
                    <td className="text-right text-xs font-semibold text-emerald-700">{rupiah(paid)}</td>
                    <td className="text-right text-xs font-bold">{rupiah(acc + paid)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Daftar komisi */}
      <Card className="mt-6">
        <CardHeader
          title="Daftar komisi"
          desc="Akrual dibuat atomik bersama rekonsiliasi receipt — tidak ada komisi yang lahir dari pembayaran yang belum terverifikasi."
          action={
            <div className="flex flex-wrap gap-1.5">
              {TAB.map((t) => (
                <a
                  key={t.v}
                  href={t.v === "semua" ? "/app/komisi" : `/app/komisi?status=${t.v}`}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition ${
                    (status ?? "semua") === t.v
                      ? "bg-navy-900 text-white ring-navy-900"
                      : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {t.l}
                </a>
              ))}
            </div>
          }
        />
        {komisiList.length === 0 ? (
          <EmptyState
            title={filter ? "Tidak ada komisi pada filter ini" : "Belum ada komisi"}
            desc="Komisi muncul otomatis ketika penerimaan booking ber-agen direkonsiliasi di halaman Keuangan."
          />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Komisi</th><th>Agen</th><th>Booking / Receipt</th><th className="text-right">Basis</th><th className="text-right">Komisi</th><th>Status</th><th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {komisiList.map((k) => (
                  <tr key={k.id}>
                    <td>
                      <p className="font-mono text-xs font-bold text-navy-900">{k.number}</p>
                      <p className="text-[11px] text-slate-400">akrual {tanggal(k.accrualAt)}{k.rateBps ? ` · ${(k.rateBps / 100).toLocaleString("id-ID")}%` : ""}</p>
                    </td>
                    <td>
                      <p className="text-xs font-bold text-navy-900">{k.agent.displayName}</p>
                      <p className="font-mono text-[11px] text-slate-400">{k.agent.code}</p>
                    </td>
                    <td>
                      <p className="font-mono text-xs font-bold text-navy-700">{k.booking.code}</p>
                      <p className="text-[11px] text-slate-500">{k.receipt ? k.receipt.number : "—"}</p>
                    </td>
                    <td className="text-right text-xs text-slate-600">{rupiah(k.basisAmount)}</td>
                    <td className="text-right text-xs font-bold">{rupiah(k.amount)}</td>
                    <td>
                      <Badge s={k.status} />
                      {k.status === "paid" && k.payoutRef ? (
                        <p className="mt-1 max-w-[160px] font-mono text-[10px] text-slate-400">{k.payoutRef}</p>
                      ) : null}
                      {k.status === "paid" && k.journalRef ? (
                        <p className="text-[10px] text-slate-400">jurnal {k.journalRef}</p>
                      ) : null}
                    </td>
                    <td>
                      {k.status === "accrued" ? (
                        <div className="flex flex-col items-end gap-1.5">
                          <form action={bayarKomisi} className="flex flex-wrap items-center justify-end gap-1.5">
                            <input type="hidden" name="commissionId" value={k.id} />
                            <input name="payoutRef" placeholder="ref transfer…" className="input !w-28 !py-1 !text-xs" aria-label={`Referensi payout ${k.number}`} />
                            <button type="submit" className="btn-emerald btn-sm">Bayar</button>
                          </form>
                          <form action={batalkanKomisi} className="flex flex-wrap items-center justify-end gap-1.5">
                            <input type="hidden" name="commissionId" value={k.id} />
                            <input name="alasan" placeholder="alasan batal…" className="input !w-28 !py-1 !text-xs" aria-label={`Alasan batal ${k.number}`} />
                            <button type="submit" className="btn-danger btn-sm">Batal</button>
                          </form>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">{k.status === "paid" ? "Selesai" : "Dibatalkan"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: komisi hanya akrual dari penerimaan yang sudah terekonsiliasi (basis = alokasi aktif),
        payout selalu double-entry sehingga neraca saldo tetap berimbang, dan pembatalan komisi memposting entry
        pembalik — jurnal asli tidak pernah diubah (append-only, ADR-007/ADR-009).
      </p>
    </>
  );
}
