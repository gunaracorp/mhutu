import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Alert, KpiCard, ProgressBar } from "@/components/ui";
import { rupiah, tanggal, tanggalWaktu } from "@/lib/format";
import { langgananEfektif, awalBulan, pemakaianVsKuota, type Pemakaian } from "@/lib/langganan";
import { ubahPaket, tandaiPastDue, pulihkanLangganan } from "./actions";
import { Icon } from "@/components/ui";

export const metadata = { title: "Langganan & Kuota" };

const LABEL_STATUS_SUB: Record<string, { label: string; cls: string }> = {
  active: { label: "Aktif", cls: "bg-emerald-100 text-emerald-800 ring-emerald-300" },
  past_due: { label: "Pembayaran tertunda", cls: "bg-amber-100 text-amber-900 ring-amber-300" },
  cancelled: { label: "Dibatalkan", cls: "bg-slate-200 text-slate-700 ring-slate-300" },
};

export default async function LanggananPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const user = await requireUser("langganan");
  const uang = canSeeMoney(user.role);
  const { ok, err } = await searchParams;
  const now = new Date();

  const [plans, subs, jumlahUser, bookingsBulanIni, vaultAgg] = await Promise.all([
    db.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { monthlyPriceAmount: "asc" } }),
    db.tenantSubscription.findMany({ where: { tenantId: user.tenantId }, orderBy: { startedAt: "desc" }, include: { plan: true } }),
    db.user.count({ where: { tenantId: user.tenantId } }),
    db.booking.count({ where: { tenantId: user.tenantId, status: { not: "cancelled" }, createdAt: { gte: awalBulan(now) } } }),
    db.vaultFile.aggregate({ where: { tenantId: user.tenantId, status: { not: "diblokir" } }, _sum: { sizeBytes: true } }),
  ]);

  const aktif = langgananEfektif(
    subs.map((s) => ({ planCode: s.planCode, status: s.status, startedAt: s.startedAt, periodEndAt: s.periodEndAt, endedAt: s.endedAt })),
    now
  );
  const planAktif = aktif ? plans.find((p) => p.code === aktif.planCode) ?? null : null;
  const usage: Pemakaian = {
    users: jumlahUser,
    bookingsBulanIni,
    storageMb: Math.round((vaultAgg._sum.sizeBytes ?? 0) / 1_048_576),
  };
  const kuota = planAktif
    ? { maxUsers: planAktif.maxUsers, maxBookingsPerMonth: planAktif.maxBookingsPerMonth, maxStorageMb: planAktif.maxStorageMb }
    : null;
  const metering = kuota ? pemakaianVsKuota(usage, kuota) : [];

  const pesanErr: Record<string, string> = {
    peran: "Perubahan paket hanya oleh DIREKTUR (keputusan pemilik entitas).",
    plan: "Paket tujuan tidak ditemukan atau sedang nonaktif.",
    sama: "Paket yang dipilih sama dengan paket aktif saat ini.",
    tidak_ada: "Tidak ada langganan aktif untuk diubah.",
  };
  const pesanOk: Record<string, string> = {
    ubah: "Paket berhasil diubah — baris lama ditutup, riwayat tetap tersimpan (berversi).",
    past_due: "Langganan ditandai pembayaran tertunda (past_due).",
    pulih: "Langganan pulih ke status aktif.",
  };

  return (
    <>
      <PageHeader
        title="Langganan & Kuota (SaaS Tenant Ops)"
        desc="Paket aktif, pemakaian nyata vs kuota, dan riwayat langganan berversi. Kuota dijaga server: booking melebihi paket ditolak dengan pesan yang jelas."
      />

      {err && pesanErr[err] ? <Alert kind="error">{pesanErr[err]}</Alert> : null}
      {!err && ok && pesanOk[ok] ? <Alert kind="success">{pesanOk[ok]}</Alert> : null}

      {planAktif && kuota ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Paket aktif" value={planAktif.name} sub={uang ? `${rupiah(planAktif.monthlyPriceAmount)} / bulan` : "Kuota dijaga server"} accent="gold" icon={<Icon name="langganan" />} />
          <KpiCard label="Status langganan" value={LABEL_STATUS_SUB[aktif?.status ?? "active"]?.label ?? "Aktif"} sub={`Masa berlaku s.d. ${tanggal(aktif?.periodEndAt ?? null)}`} accent="navy" icon={<Icon name="perisai" />} />
          <KpiCard label="Booking bulan ini" value={usage.bookingsBulanIni} sub={`Kuota paket: ${kuota.maxBookingsPerMonth} / bulan`} accent="emerald" icon={<Icon name="booking" />} />
          <KpiCard label="Penyimpanan terpakai" value={`${usage.storageMb} MB`} sub={`Kuota paket: ${kuota.maxStorageMb} MB`} accent="navy" icon={<Icon name="brankas" />} />
        </div>
      ) : (
        <div className="mt-4">
          <Alert kind="warning">Belum ada langganan aktif — pilih paket di bawah untuk mengaktifkan kuota.</Alert>
        </div>
      )}

      {/* Metering vs kuota */}
      {metering.length > 0 ? (
        <Card className="mt-6">
          <CardHeader
            title="Pemakaian vs kuota (ambang 80% TERBUKA)"
            desc="Aman di bawah 80% · hampir 80–100% · lebih di atas 100% (booking baru ditolak server)."
          />
          <div className="grid gap-5 px-5 py-4 sm:grid-cols-3">
            {metering.map((m) => (
              <div key={m.key}>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <p className="text-xs font-bold text-pine-900">{m.label}</p>
                  <p className="text-xs font-semibold text-slate-500">
                    {m.terpakai.toLocaleString("id-ID")} / {m.kuota.toLocaleString("id-ID")}
                  </p>
                </div>
                <ProgressBar
                  value={m.terpakai}
                  max={m.kuota}
                  tone={m.status === "lebih" ? "bg-rose-500" : m.status === "hampir" ? "bg-amber-500" : "bg-emerald-500"}
                />
                <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {m.pct}% · {m.status}
                </p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Katalog paket + aksi */}
      <Card className="mt-6">
        <CardHeader title="Katalog paket" desc="Perubahan paket hanya oleh DIREKTUR. Baris langganan lama ditutup, baris baru lahir — riwayat tidak pernah diubah." />
        <div className="grid gap-4 px-5 py-5 md:grid-cols-3">
          {plans.map((p) => {
            const isAktif = planAktif?.code === p.code;
            return (
              <div
                key={p.code}
                className={`rounded-2xl border p-5 transition ${
                  isAktif
                    ? "border-zamrud-300 bg-gradient-to-b from-zamrud-50 to-white shadow-[0_12px_30px_-18px_rgba(0,152,75,0.55)] ring-1 ring-zamrud-300"
                    : "border-slate-200 bg-white hover:border-pine-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-extrabold text-pine-950">{p.name}</p>
                  {isAktif ? (
                    <span className="rounded-full bg-zamrud-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-zamrud-700 ring-1 ring-zamrud-300">Paket ini</span>
                  ) : null}
                </div>
                <p className="mt-1 text-lg font-extrabold text-pine-950">
                  {rupiah(p.monthlyPriceAmount)}<span className="text-xs font-semibold text-slate-400"> / bulan</span>
                </p>
                <ul className="mt-3 space-y-1 text-xs text-slate-600">
                  <li>· Maks {p.maxUsers} pengguna</li>
                  <li>· Maks {p.maxBookingsPerMonth} booking / bulan</li>
                  <li>· Penyimpanan {p.maxStorageMb.toLocaleString("id-ID")} MB</li>
                </ul>
                <form action={ubahPaket} className="mt-4">
                  <input type="hidden" name="planCode" value={p.code} />
                  <button
                    type="submit"
                    disabled={isAktif || !user || user.role !== "DIREKTUR"}
                    className={isAktif ? "w-full cursor-default rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-400" : "btn-primary btn-sm w-full"}
                    title={user.role !== "DIREKTUR" ? "Hanya DIREKTUR" : undefined}
                  >
                    {isAktif ? "Sedang aktif" : "Pindah ke paket ini"}
                  </button>
                </form>
              </div>
            );
          })}
        </div>
        {user.role === "DIREKTUR" && aktif ? (
          <div className="flex flex-wrap gap-3 border-t border-slate-100 px-5 py-4">
            <form action={tandaiPastDue}>
              <button type="submit" className="btn-ghost btn-sm" disabled={aktif.status !== "active"}>Tandai pembayaran tertunda</button>
            </form>
            <form action={pulihkanLangganan}>
              <button type="submit" className="btn-emerald btn-sm" disabled={aktif.status !== "past_due"}>Pulihkan ke aktif</button>
            </form>
          </div>
        ) : null}
      </Card>

      {/* Riwayat langganan berversi */}
      <Card className="mt-6">
        <CardHeader title={`Riwayat langganan (${subs.length} baris)`} desc="Append-only: baris lama ditutup dengan endedAt — tidak pernah diubah." />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr><th>Paket</th><th>Status</th><th>Mulai</th><th>Masa berlaku</th><th>Ditutup</th><th>Diubah oleh</th><th>Catatan</th></tr>
            </thead>
            <tbody>
              {subs.map((s) => {
                const st = LABEL_STATUS_SUB[s.status] ?? { label: s.status, cls: "bg-slate-100 text-slate-700 ring-slate-200" };
                return (
                  <tr key={s.id} className={s.endedAt == null ? "bg-zamrud-50/40" : ""}>
                    <td className="text-xs font-bold text-pine-950">{s.plan.name} <span className="font-mono text-[10px] font-normal text-slate-400">({s.planCode})</span></td>
                    <td><span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ring-inset ${st.cls}`}>{st.label}</span></td>
                    <td className="whitespace-nowrap text-xs text-slate-600">{tanggalWaktu(s.startedAt)}</td>
                    <td className="whitespace-nowrap text-xs text-slate-600">{tanggal(s.periodEndAt)}</td>
                    <td className="whitespace-nowrap text-xs text-slate-500">{s.endedAt ? tanggalWaktu(s.endedAt) : "—"}</td>
                    <td className="text-xs text-slate-600">{s.changedByName} <span className="text-[10px] uppercase text-slate-400">{s.changedByRole}</span></td>
                    <td className="max-w-xs truncate text-xs text-slate-500">{s.note ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Model langganan demo — harga/kuota contoh, bukan studi harga independen (F053 tetap DESIGNED sampai studi tersedia).
        Pada produksi: tagihan via invoice platform + webhook pembayaran; kuota dijaga server pada titik mutasi (bukan hanya tampilan).
      </p>
    </>
  );
}
