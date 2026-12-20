import { Alert, Icon } from "@/components/ui";
import { mintaOtpPortal, verifikasiOtpPortal, mintaOtpAgen, verifikasiOtpAgen } from "./actions";
import { db } from "@/lib/db";
import { dekripsiOtp } from "@/lib/kripto";
import { statusOtp, OTP_MAKS_PERCOBAAN } from "@/lib/otp";

export const metadata = { title: "Masuk Portal Jamaah" };

const PESAN_ERR: Record<string, string> = {
  invalid: "Kode booking atau 4 digit akhir nomor HP tidak cocok. Periksa kembali atau hubungi pendamping Anda.",
  agent_invalid: "Kode agen atau 4 digit akhir HP agen tidak cocok.",
  otp_invalid: "Permintaan OTP tidak dikenali. Silakan mulai dari awal.",
  otp_rate: "Terlalu sering meminta kode. Tunggu beberapa menit, lalu coba lagi (maks 3 permintaan per 10 menit).",
  otp_salah: "Kode OTP salah — periksa 6 digit yang dikirim, atau minta kode baru bila percobaan habis.",
  otp_terkunci: "Percobaan habis (3 kali salah). Kode dikunci — minta kode baru.",
  otp_kedaluwarsa: "Kode OTP kedaluwarsa (berlaku 5 menit). Silakan minta kode baru.",
  otp_terpakai: "Kode sudah pernah dipakai. Silakan minta kode baru.",
};

export default async function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; otp?: string; ref?: string; urusan?: string }>;
}) {
  const sp = await searchParams;
  const err = sp.err;

  // ===== Langkah 2: verifikasi OTP =====
  if (sp.otp && sp.ref) {
    const otpId = Number(sp.otp);
    const ref = sp.ref.trim().toUpperCase();
    const urusan = sp.urusan === "agen" ? "AGEN" : "PORTAL";
    const row = Number.isInteger(otpId) ? await db.portalOtp.findUnique({ where: { id: otpId } }) : null;
    const sah = row && row.purpose === urusan && row.subjectRef === ref ? row : null;
    const st = sah ? statusOtp(sah, new Date()) : "TIDAK_ADA";
    const sisaPercobaan = sah ? Math.max(0, OTP_MAKS_PERCOBAAN - sah.attempts) : 0;
    // Kotak demo: hanya saat channel demo_screen & kode masih aktif (produksi: adapter WA/SMS).
    const kodeDemo = sah && sah.channel === "demo_screen" && st === "AKTIF" ? dekripsiOtp(sah.otpEncrypted) : null;

    return (
      <div className="mx-auto max-w-xl">
        <div className="card p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pine-950 text-zamrud-400">
              <Icon name="portal" className="h-5.5 w-5.5" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-pine-950">Verifikasi OTP</h1>
              <p className="text-xs text-slate-500">
                {urusan === "AGEN" ? "Portal agen" : "Portal jamaah"} · {ref} · nomor {sah?.maskedPhone ?? "***"}
              </p>
            </div>
          </div>

          {err && PESAN_ERR[err] ? (
            <div className="mt-5"><Alert kind="error">{PESAN_ERR[err]}</Alert></div>
          ) : null}

          {st !== "AKTIF" && !err ? (
            <div className="mt-5">
              <Alert kind="error">
                {st === "TERKUNCI" ? PESAN_ERR.otp_terkunci : st === "KEDALUWARSA" ? PESAN_ERR.otp_kedaluwarsa : st === "TERPAKAI" ? PESAN_ERR.otp_terpakai : PESAN_ERR.otp_invalid}
              </Alert>
            </div>
          ) : null}

          {kodeDemo ? (
            <div className="mt-5 rounded-xl border-2 border-dashed border-zamrud-400/60 bg-zamrud-50 px-4 py-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-widest text-amber-600">Kode demo — hanya tampil di mode demonstrasi</p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-[0.35em] text-pine-950">{kodeDemo}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Produksi: kode dikirim via WhatsApp/SMS/email (ADR-030) dan <b>tidak pernah</b> tampil di layar.
              </p>
            </div>
          ) : null}

          {st === "AKTIF" ? (
            <form action={urusan === "AGEN" ? verifikasiOtpAgen : verifikasiOtpPortal} className="mt-6 space-y-4">
              <input type="hidden" name="otpId" value={otpId} />
              <input type="hidden" name="ref" value={ref} />
              <div>
                <label htmlFor="otpKode" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                  6 digit kode OTP
                </label>
                <input
                  id="otpKode"
                  name="otpKode"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="••••••"
                  className="input w-full text-center font-mono text-lg tracking-[0.5em]"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Berlaku 5 menit · sisa percobaan {sisaPercobaan}× · kode sekali pakai.
                </p>
              </div>
              <button type="submit" className="btn-primary w-full justify-center py-2.5">Verifikasi &amp; Masuk</button>
            </form>
          ) : (
            <form action={urusan === "AGEN" ? mintaOtpAgen : mintaOtpPortal} className="mt-6 space-y-4">
              <input type="hidden" name="kode" value={ref} />
              {urusan === "AGEN" ? null : (
                <div>
                  <label htmlFor="digitUlang" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                    4 digit akhir nomor HP (untuk minta kode baru)
                  </label>
                  <input id="digitUlang" name="digit" inputMode="numeric" pattern="\d{4}" maxLength={4} className="input w-full font-mono tracking-[0.3em]" required />
                </div>
              )}
              {urusan === "AGEN" ? (
                <div>
                  <label htmlFor="digitUlangA" className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
                    4 digit akhir HP agen (untuk minta kode baru)
                  </label>
                  <input id="digitUlangA" name="digit" inputMode="numeric" pattern="\d{4}" maxLength={4} className="input w-full font-mono tracking-[0.3em]" required />
                </div>
              ) : null}
              <button type="submit" className="btn-ghost w-full justify-center py-2.5">Minta Kode Baru</button>
            </form>
          )}

          <p className="mt-4 text-center text-xs text-slate-400">
            <a href="/portal" className="font-bold text-pine-700 hover:underline">← Kembali ke halaman masuk</a>
          </p>
        </div>
      </div>
    );
  }

  // ===== Langkah 1: identitas → terbitkan OTP =====
  return (
    <div className="mx-auto max-w-xl">
      <div className="card p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pine-950 text-zamrud-400">
            <Icon name="portal" className="h-5.5 w-5.5" />
          </span>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-pine-950">Masuk Portal Jamaah</h1>
            <p className="text-xs text-slate-500">Pantau status booking, pembayaran, dokumen, dan keberangkatan Anda.</p>
          </div>
        </div>

        {err && PESAN_ERR[err] ? (
          <div className="mt-5"><Alert kind="error">{PESAN_ERR[err]}</Alert></div>
        ) : null}

        <form action={mintaOtpPortal} className="mt-6 space-y-4">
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
          <button type="submit" className="btn-primary w-full justify-center py-2.5">Kirim Kode OTP</button>
        </form>

        <div className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          <p className="font-bold text-pine-900">Akun demo</p>
          <p className="mt-1 font-mono">Kode booking: <b>BKG-2026-001</b> · 4 digit HP: <b>1127</b></p>
          <p className="mt-1">Langkah berikutnya menampilkan kode OTP demo di layar (data sepenuhnya sintetis — bukan data jamaah sungguhan).</p>
        </div>

        {/* Batch 5 — F031 portal agen (sekarang juga ber-OTP) */}
        <details className="mt-4 border-t border-slate-100 pt-4">
          <summary className="cursor-pointer text-xs font-bold text-pine-900">Anda agen? Masuk Portal Agen</summary>
          <form action={mintaOtpAgen} className="mt-3 space-y-3">
            <input name="kode" placeholder="Kode agen (cth. AG-004)" className="input w-full font-mono" required />
            <input name="digit" placeholder="4 digit akhir HP agen" inputMode="numeric" pattern="\d{4}" maxLength={4} className="input w-full font-mono tracking-[0.3em]" required />
            <button type="submit" className="btn-ghost w-full justify-center py-2">Kirim Kode OTP Agen</button>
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
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pine-50 text-pine-700">
              <Icon name={c.i} className="h-4 w-4" />
            </span>
            <p className="mt-2 text-sm font-bold text-pine-950">{c.t}</p>
            <p className="mt-0.5 text-xs text-slate-500">{c.d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
