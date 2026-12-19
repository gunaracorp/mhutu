// Batch 9 (ADR-043) — Rencana kerja tahunan EXPLAINABLE (F036).
// Target bulanan vs aktual dari receipt nyata; lensa PESTEL bobot TERBUKA (Σ=100).
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, Alert, Badge, EmptyState, ProgressBar } from "@/components/ui";
import { rupiah } from "@/lib/format";
import { skorLensa, capaianBulanan, LENS_AKURAN } from "@/lib/erp9";
import { buatRencana, simpanTarget, simpanLensa, ubahStatusRencana } from "./actions";

export const metadata = { title: "Perencanaan Tahunan" };

const PRODUK = ["umrah", "haji", "wisata_muslim", "layanan_lain"] as const;

export default async function PerencanaanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("perencanaan");
  const { err } = await searchParams;

  const plans = await db.annualPlan.findMany({
    where: { tenantId: user.tenantId },
    include: { targets: true, lenses: true },
    orderBy: { year: "desc" },
  });

  // Aktual revenue per bulan tahun berjalan: receipt non-reversed (satu sumber kas nyata).
  const tahunSekarang = new Date().getFullYear();
  const receipts = await db.receipt.findMany({
    where: { tenantId: user.tenantId, verificationStatus: { not: "reversed" } },
    select: { amount: true, receivedAt: true, booking: { include: { departure: { include: { package: { select: { type: true } } } } } } },
  });

  const aktualPerBulan = new Map<number, number>();
  for (const r of receipts) {
    if (r.receivedAt.getFullYear() === tahunSekarang) {
      const m = r.receivedAt.getMonth() + 1;
      aktualPerBulan.set(m, (aktualPerBulan.get(m) ?? 0) + r.amount);
    }
  }
  const totalAktual = [...aktualPerBulan.values()].reduce((s, v) => s + v, 0);

  return (
    <>
      <PageHeader
        title="Perencanaan Kerja Tahunan — Explainable (F036)"
        desc="Target bulanan per produk dibandingkan dengan penerimaan nyata. Lensa lingkungan usaha memakai kerangka PESTEL dengan BOBOT MILIK TENANT SENDIRI (Σ = 100, divalidasi server) — berkebalikan dengan skor industri yang bobotnya rahasia."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "bobot" ? "Σ bobot lensa WAJIB tepat 100 — ditolak server." : err === "sudah_ada" ? "Rencana untuk tahun itu sudah ada (unik per tahun)." : err === "tanpa_baris" ? "Tidak ada sel yang diisi." : "Lengkapi isian terlebih dahulu."}
          </Alert>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={`Aktual penerimaan ${tahunSekarang}`} value={rupiah(totalAktual)} accent="navy" sub={`${receipts.length} receipt non-reversed`} />
        <KpiCard label="Rencana" value={plans.length} accent="emerald" sub={`${plans.filter((p) => p.status === "aktif").length} aktif`} />
        <KpiCard label="Target tahun aktif" value={rupiah(plans.filter((p) => p.status === "aktif").reduce((s, p) => s + p.targets.reduce((x, t) => x + t.revenueTargetAmount, 0), 0))} accent="gold" sub="Σ semua bulan & produk" />
        <KpiCard label="Lensa PESTEL" value={plans.filter((p) => p.lenses.length > 0).length} accent="navy" sub="plan dengan penilaian lingkungan" />
      </div>

      {/* Buat rencana */}
      <details className="card mb-6 overflow-hidden">
        <summary className="cursor-pointer select-none px-5 py-4 text-sm font-bold text-navy-900 hover:bg-slate-50">+ Rencana tahun baru</summary>
        <form action={buatRencana} className="grid gap-3 border-t border-slate-100 px-5 py-5 sm:grid-cols-3">
          <input name="year" type="number" min={2020} max={2100} className="input" placeholder={`Tahun (cth. ${tahunSekarang + 1})`} required />
          <input name="title" className="input sm:col-span-2" placeholder="Judul rencana — cth. Ekspansi Umrah Plus & Wisata Halal" required />
          <button type="submit" className="btn-primary">Buat rencana (draft)</button>
        </form>
      </details>

      {plans.length === 0 ? (
        <div className="mb-6"><EmptyState title="Belum ada rencana" desc="Buat rencana tahun pertama, isi target bulanan per produk, lalu nilai lingkungan usaha dengan lensa PESTEL." /></div>
      ) : null}

      {plans.map((plan) => {
        const targetTotal = plan.targets.reduce((s, t) => s + t.revenueTargetAmount, 0);
        const lens = skorLensa(plan.lenses);
        const capaian = capaianBulanan(
          plan.targets.map((t) => ({ month: t.month, revenueTargetAmount: t.revenueTargetAmount })),
          plan.year === tahunSekarang ? aktualPerBulan : new Map()
        );
        const tercapai = capaian.filter((c) => c.capaianPersen != null && c.capaianPersen >= 100).length;

        return (
          <Card key={plan.id} className="mb-6">
            <CardHeader
              title={`${plan.year} — ${plan.title}`}
              desc={`Status ${plan.status} · dibuat ${plan.createdByName} · target Rp ${targetTotal.toLocaleString("id-ID")}${plan.year === tahunSekarang ? " · aktual vs target dibanding langsung" : " (tahun bukan berjalan — aktual tidak dibandingkan)"}`}
              action={<Badge s={plan.status === "aktif" ? "selesai" : plan.status === "arsip" ? "ditolak" : "draft"} />}
            />

            {/* Target vs aktual */}
            <div className="overflow-x-auto scrollbar-thin px-5 pb-4">
              <table className="table-base">
                <thead><tr><th>Bulan</th><th className="text-right">Target</th>{plan.year === tahunSekarang ? <th className="text-right">Aktual</th> : null}{plan.year === tahunSekarang ? <th>Capaian</th> : null}<th className="text-right">Jamaah target</th></tr></thead>
                <tbody>
                  {capaian.filter((c) => c.target > 0 || (plan.year === tahunSekarang && c.aktual > 0)).map((c) => (
                    <tr key={c.month}>
                      <td className="text-sm font-semibold">{String(c.month).padStart(2, "0")}</td>
                      <td className="text-right text-sm">{rupiah(c.target)}</td>
                      {plan.year === tahunSekarang ? <td className="text-right text-sm">{rupiah(c.aktual)}</td> : null}
                      {plan.year === tahunSekarang ? (
                        <td className="w-40">
                          {c.capaianPersen == null ? <span className="text-xs text-slate-400">tanpa target</span> : (
                            <div className="flex items-center gap-2">
                              <ProgressBar value={Math.min(c.capaianPersen, 100)} max={100} />
                              <span className="text-[11px] font-bold">{c.capaianPersen}%</span>
                            </div>
                          )}
                        </td>
                      ) : null}
                      <td className="text-right text-xs text-slate-600">{plan.targets.filter((t) => t.month === c.month).reduce((s, t) => s + t.pilgrimTargetQty, 0)} jamaah</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {plan.year === tahunSekarang ? <p className="mt-2 text-xs text-slate-500">{tercapai} bulan mencapai ≥ 100% target.</p> : null}
            </div>

            {/* Editor target */}
            <details className="border-t border-slate-100 px-5 py-4">
              <summary className="cursor-pointer text-sm font-bold text-navy-900">Edit target bulanan × produk</summary>
              <form action={simpanTarget} className="mt-3">
                <input type="hidden" name="planId" value={plan.id} />
                <div className="overflow-x-auto scrollbar-thin">
                  <table className="table-base">
                    <thead><tr><th>Bulan</th>{PRODUK.map((p) => <th key={p} className="text-right">{p} (Rp / jamaah)</th>)}</tr></thead>
                    <tbody>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                        <tr key={m}>
                          <td className="text-xs font-bold">{String(m).padStart(2, "0")}</td>
                          {PRODUK.map((p) => {
                            const t = plan.targets.find((x) => x.month === m && x.productType === p);
                            return (
                              <td key={p} className="text-right">
                                <div className="flex justify-end gap-1">
                                  <input name={`rev_${m}_${p}`} type="number" min={0} defaultValue={t?.revenueTargetAmount ?? 0} className="input !w-28 !px-1.5 !py-1 text-[11px]" aria-label={`Target revenue bulan ${m} ${p}`} />
                                  <input name={`qty_${m}_${p}`} type="number" min={0} defaultValue={t?.pilgrimTargetQty ?? 0} className="input !w-14 !px-1.5 !py-1 text-[11px]" aria-label={`Target jamaah bulan ${m} ${p}`} />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="submit" className="btn-primary btn-sm mt-3">Simpan target (ganti seluruh matriks)</button>
              </form>
            </details>

            {/* Lensa PESTEL */}
            <details className="border-t border-slate-100 px-5 py-4">
              <summary className="cursor-pointer text-sm font-bold text-navy-900">
                Lensa PESTEL (bobot terbuka) {plan.lenses.length > 0 ? `— skor lingkungan: ${lens.valid ? lens.skor.toFixed(2) : "bobot ≠ 100"}/5.00` : ""}
              </summary>
              <form action={simpanLensa} className="mt-3 grid gap-2">
                <input type="hidden" name="planId" value={plan.id} />
                {LENS_AKURAN.map((cat) => {
                  const l = plan.lenses.find((x) => x.category === cat);
                  return (
                    <div key={cat} className="flex flex-wrap items-center gap-2">
                      <span className="w-24 text-xs font-bold capitalize text-navy-950">{cat}</span>
                      <input name={`w_${cat}`} type="number" min={0} max={100} defaultValue={l?.weight ?? 0} className="input !w-20 !px-2 !py-1 text-xs" aria-label={`Bobot ${cat}`} />
                      <span className="text-[10px] text-slate-400">bobot</span>
                      <input name={`s_${cat}`} type="number" min={0} max={5} defaultValue={l?.score ?? 0} className="input !w-16 !px-2 !py-1 text-xs" aria-label={`Skor ${cat}`} />
                      <span className="text-[10px] text-slate-400">skor 1–5 (0 = kosongkan)</span>
                      <input name={`n_${cat}`} defaultValue={l?.note ?? ""} className="input min-w-48 flex-1 !px-2 !py-1 text-xs" placeholder="Catatan internal terdokumentasi" aria-label={`Catatan ${cat}`} />
                    </div>
                  );
                })}
                <p className="text-[11px] text-slate-500">Σ bobot wajib tepat 100. Skor lingkungan = Σ(bobot × skor)/100 — formula tampil terbuka, tanpa angka rahasia.</p>
                <button type="submit" className="btn-primary btn-sm w-fit">Simpan lensa</button>
              </form>
            </details>

            {/* Status */}
            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-4">
              {["draft", "aktif", "arsip"].map((s) => (
                <form key={s} action={ubahStatusRencana}>
                  <input type="hidden" name="planId" value={plan.id} />
                  <input type="hidden" name="status" value={s} />
                  <button type="submit" disabled={plan.status === s} className={`btn btn-sm ${plan.status === s ? "bg-navy-900 text-white" : "btn-ghost"}`}>{s === "aktif" ? "Jadikan aktif" : s === "arsip" ? "Arsipkan" : "Jadikan draft"}</button>
                </form>
              ))}
            </div>
          </Card>
        );
      })}

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-043): aktual dihitung dari receipt non-reversed satu sumber data (F001) — bukan input manual kedua.
        Lensa PESTEL membahas kondisi lingkungan usaha secara terstruktur dengan bobot milik tenant; skema ini sengaja TIDAK
        memakai bobot rahasia pihak industri mana pun. Keputusan strategis tetap pada direksi, angka hanya alat bantu.
      </p>
    </>
  );
}
