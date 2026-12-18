import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tambahSurvey } from "./actions";

export const metadata = { title: "Survei Kepuasan" };

const KATEGORI = [
  { key: "qAkomodasi", label: "Akomodasi" },
  { key: "qPemandu", label: "Pemandu" },
  { key: "qTransportasi", label: "Transportasi" },
  { key: "qKonsumsi", label: "Konsumsi" },
  { key: "qKeseluruhan", label: "Keseluruhan" },
] as const;

export default async function SurveiPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("survei");
  const { err } = await searchParams;

  const [departures, responses] = await Promise.all([
    db.departure.findMany({
      where: { tenantId: user.tenantId, status: { in: ["open", "closed", "departed", "completed"] } },
      include: { package: true },
      orderBy: { departureDate: "desc" },
      take: 12,
    }),
    db.surveyResponse.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { submittedAt: "desc" },
      include: { departure: { include: { package: true } } },
      take: 60,
    }),
  ]);

  // Agregat deterministik per keberangkatan
  const perDeparture = departures
    .map((d) => {
      const rs = responses.filter((r) => r.departureId === d.id);
      const avgOf = (pick: (r: (typeof rs)[number]) => number) =>
        rs.length === 0 ? null : rs.reduce((s, r) => s + pick(r), 0) / rs.length;
      return {
        departure: d,
        count: rs.length,
        akomodasi: avgOf((r) => r.qAkomodasi),
        pemandu: avgOf((r) => r.qPemandu),
        transportasi: avgOf((r) => r.qTransportasi),
        konsumsi: avgOf((r) => r.qKonsumsi),
        keseluruhan: avgOf((r) => r.qKeseluruhan),
        komentar: rs.filter((r) => r.comment).slice(0, 3).map((r) => ({ nama: r.respondentName, isi: r.comment! })),
      };
    })
    .filter((x) => x.count > 0);

  const totalRata = (() => {
    if (responses.length === 0) return null;
    const keys = KATEGORI.map((k) => k.key);
    return keys.reduce((s, k) => s + responses.reduce((s2, r) => s2 + (r[k] as number), 0) / responses.length, 0) / keys.length;
  })();

  const pesanErr: Record<string, string> = {
    isi: "Nama responden dan keberangkatan wajib diisi.",
    skala: "Skor wajib 1–5.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
  };

  const sel = (key: string) => (
    <select name={key} className="input" defaultValue="5">
      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} — {["sangat baik","baik","cukup","kurang","buruk"][5-n]}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader
        title="Survei Kepuasan Pasca-Perjalanan"
        desc="Feedback jamaah terstruktur per keberangkatan — agregat deterministik, tanpa opini sistem (F027)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total respons" value={responses.length} sub={`${perDeparture.length} keberangkatan dinilai`} icon={<Icon name="survei" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Rata-rata global" value={totalRata == null ? "—" : totalRata.toFixed(2)} sub="skala 1–5, semua kategori" icon={<Icon name="cek" className="h-5 w-5" />} accent="emerald" />
        <KpiCard
          label="Keberangkatan terbaik"
          value={perDeparture.length === 0 ? "—" : (() => {
            const best = [...perDeparture].sort((a, b) => (b.keseluruhan ?? 0) - (a.keseluruhan ?? 0))[0];
            return best.departure.code;
          })()}
          sub="skor keseluruhan tertinggi"
          icon={<Icon name="kaaba" className="h-5 w-5" />}
          accent="gold"
        />
        <KpiCard
          label="Perlu perhatian"
          value={perDeparture.filter((x) => (x.keseluruhan ?? 5) < 3.5).length}
          sub="skor keseluruhan < 3,5"
          icon={<Icon name="bahaya" className="h-5 w-5" />}
          accent="rose"
        />
      </div>

      {/* Form respons */}
      <Card className="mt-6">
        <CardHeader
          title="Catat respons survei"
          desc="Diisi staf atas laporan jamaah (atau dari kertas survei pasca-perjalanan). Skala 1–5 wajib."
        />
        <form action={tambahSurvey} className="grid gap-3 px-5 py-4 sm:grid-cols-3">
          <div className="sm:col-span-1">
            <label className="label" htmlFor="sv-dep">Keberangkatan</label>
            <select id="sv-dep" name="departureId" className="input">
              {departures.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.package.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-1">
            <label className="label" htmlFor="sv-nama">Nama responden</label>
            <input id="sv-nama" name="respondentName" className="input" placeholder="cth. Hj. Fatimah" />
          </div>
          <div className="sm:col-span-3 grid gap-2 sm:grid-cols-5">
            {KATEGORI.map((k) => (
              <div key={k.key}><label className="label">{k.label}</label>{sel(k.key)}</div>
            ))}
          </div>
          <div className="sm:col-span-3">
            <label className="label" htmlFor="sv-cmt">Komentar (opsional)</label>
            <textarea id="sv-cmt" name="comment" rows={2} className="input" placeholder="saran/keluhan ringkas" />
          </div>
          <div className="sm:col-span-3"><button type="submit" className="btn-primary btn-sm">Simpan respons</button></div>
        </form>
      </Card>

      {/* Agregat per keberangkatan */}
      <Card className="mt-5">
        <CardHeader title="Agregat per keberangkatan" desc="Rata-rata per kategori — dihitung server, identik dengan hasil verifikasi script." />
        {perDeparture.length === 0 ? (
          <EmptyState title="Belum ada respons survei" />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Keberangkatan</th><th className="text-right">n</th>
                  {KATEGORI.map((k) => <th key={k.key} className="text-right">{k.label}</th>)}
                  <th>Komentar</th>
                </tr>
              </thead>
              <tbody>
                {perDeparture.map((x) => (
                  <tr key={x.departure.id}>
                    <td>
                      <p className="font-mono text-xs font-bold text-navy-900">{x.departure.code}</p>
                      <p className="text-[11px] text-slate-400">{x.departure.package.name}</p>
                    </td>
                    <td className="text-right text-sm">{x.count}</td>
                    {KATEGORI.map((k) => {
                      const v = x[k.key as "akomodasi" | "pemandu" | "transportasi" | "konsumsi" | "keseluruhan"] as number | null;
                      return (
                        <td key={k.key} className="text-right">
                          <span className={`text-sm font-bold ${(v ?? 5) >= 4 ? "text-emerald-700" : (v ?? 5) >= 3.5 ? "text-amber-700" : "text-rose-700"}`}>
                            {v == null ? "—" : v.toFixed(1)}
                          </span>
                        </td>
                      );
                    })}
                    <td className="max-w-[220px] text-[11px] text-slate-500">
                      {x.komentar.map((c, i) => <p key={i}>“{c.isi}” — {c.nama}</p>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: skor dijaga 1–5 di server (bukan hanya di browser), agregat tanpa identitas lengkap jamaah
        (nama responden bebas — privasi), dan setiap penyimpanan respons masuk audit + outbox. Pemakaian hasil survei
        untuk klaim publik wajib melewati review Kepatuhan (bukan klaim pemasaran otomatis).
      </p>
    </>
  );
}
