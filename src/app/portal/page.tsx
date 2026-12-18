import { Alert, Icon } from "@/components/ui";
import { agentLogin, portalLogin } from "./actions";

export const metadata = { title: "Masuk Portal Jamaah" };

export default async function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;

  return (
    <div className="mx-auto max-w-xl">
      <div className="card p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-gold-400">
            <Icon name="portal" className="h-5.5 w-5.5" />
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-navy-950">Masuk Portal Jamaah</h1>
            <p className="text-xs text-slate-500">Pantau status booking, pembayaran, dokumen, dan keberangkatan Anda.</p>
          </div>
        </div>

        {err ? (
          <div className="mt-5"><Alert kind="error">Kode booking atau 4 digit akhir nomor HP tidak cocok. Periksa kembali atau hubungi pendamping Anda.</Alert></div>
        ) : null}

        <form action={portalLogin} className="mt-6 space-y-4">
          <div>
            <label htmlFor="kode" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">Kode booking</label>
            <input
              id="kode"
              name="kode"
              placeholder="BKG-2026-001"
              className="input w-full font-mono"
              autoComplete="off"
              required
            />
            <p className="mt-1 text-[11px] text-slate-400">Tertera pada kartu konfirmasi pendaftaran dari pendamping Anda.</p>
          </div>
          <div>
            <label htmlFor="digit" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">4 digit akhir nomor HP jamaah</label>
            <input
              id="digit"
              name="digit"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              placeholder="mis. 1127"
              className="input w-full font-mono tracking-[0.3em]"
              autoComplete="off"
              required
            />
            <p className="mt-1 text-[11px] text-slate-400">Nomor HP yang Anda daftarkan saat pendaftaran.</p>
          </div>
          <button type="submit" className="btn-primary w-full justify-center py-2.5">Masuk Portal</button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          <p className="font-bold text-navy-900">Akun demo</p>
          <p className="mt-1 font-mono">Kode booking: <b>BKG-2026-001</b> · 4 digit HP: <b>1127</b></p>
          <p className="mt-1">Data sepenuhnya sintetis untuk demonstrasi — bukan data jamaah sungguhan.</p>
        </div>

        {/* Batch 5 — F031 portal agen */}
        <details className="mt-4 border-t border-slate-100 pt-4">
          <summary className="cursor-pointer text-xs font-bold text-navy-900">Anda agen? Masuk Portal Agen</summary>
          <form action={agentLogin} className="mt-3 space-y-3">
            <input name="kode" placeholder="Kode agen (cth. AG-004)" className="input w-full font-mono" required />
            <input name="digit" placeholder="4 digit akhir HP agen" inputMode="numeric" pattern="\d{4}" maxLength={4} className="input w-full font-mono tracking-[0.3em]" required />
            <button type="submit" className="btn-ghost w-full justify-center py-2">Masuk Portal Agen</button>
          </form>
        </details>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          { t: "Status pembayaran", d: "Sisa tagihan & riwayat penerimaan yang sudah terverifikasi.", i: "uang" },
          { t: "Kelengkapan dokumen", d: "Checklist paspor, visa, vaksin, dan buku manasik Anda.", i: "brankas" },
          { t: "Info keberangkatan", d: "Tanggal, hotel, countdown H-, dan jadwal program.", i: "kalender" },
        ].map((c) => (
          <div key={c.t} className="card p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
              <Icon name={c.i} className="h-4 w-4" />
            </span>
            <p className="mt-2 text-sm font-bold text-navy-950">{c.t}</p>
            <p className="mt-0.5 text-xs text-slate-500">{c.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
