import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Alert, KpiCard } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { uriOtpauth, dekripsiSecretTotp, SANDI_MIN_PANJANG } from "@/lib/mfa";
import { daftarSesiAktif, labelPerangkat } from "@/lib/sesi";
import { gantiKataSandi, mulaiMfa, matikanMfa, cabutSesiSatuan, cabutSesiLainnyaAksi } from "./actions";
import { KonfirmasiMfaForm, BuatUlangKodeCadanganForm } from "./mfa-forms";

export const metadata = { title: "Keamanan Akun" };

// Batch 11 (ADR-047) — Pusat Keamanan Akun: kebijakan sandi P23 + MFA TOTP.
// Halaman untuk SEMUA peran (ganti sandi = hak setiap pengguna); provisioning MFA
// hanya DIREKTUR/FINANCE (guard di server action, deny-by-default di UI ini pun).

const PESAN_ERR: Record<string, string> = {
  akun: "Akun belum memiliki kredensial sandi — hubungi pemilik sistem.",
  sandi_lama: "Kata sandi lama salah.",
  konfirmasi: "Ketik ulang sandi baru tidak sama.",
  kebijakan: "Sandi baru belum memenuhi kebijakan P23 — periksa daftar di bawah.",
  pakai_ulang: "Sandi tidak boleh sama dengan sandi aktif atau 3 sandi terakhir.",
  peran: "MFA TOTP hanya untuk peran DIREKTUR / FINANCE.",
  aktif: "MFA sudah aktif sebelumnya.",
  belum_aktif: "MFA belum aktif.",
  rusak: "Secret MFA rusak / tidak dapat didekripsi — akses tetap ditolak (fail-closed).",
  kode: "Kode verifikasi tidak valid atau sudah dipakai.",
  sesi: "Sesi tidak ditemukan atau bukan milik Anda — pencabutan ditolak (anti-IDOR).",
};

const PESAN_OK: Record<string, string> = {
  sandi: "Kata sandi berhasil diganti — sandi lama tersimpan di riwayat (append-only). Token perangkat ini dirotasi dan perangkat lain dicabut.",
  mfa_matikan: "MFA dimatikan — secret dan seluruh kode cadangan dihapus.",
  sesi: "Perangkat dicabut — sesi tersebut tidak berlaku lagi di server.",
};

export default async function KeamananPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; err?: string; rincian?: string; mfa?: string; wajib?: string; n?: string }>;
}) {
  const session = await requireUser("keamanan");
  const { ok, err, rincian, mfa, wajib, n } = await searchParams;
  const bolehMfa = session.role === "DIREKTUR" || session.role === "FINANCE";

  const row = await db.user.findUnique({
    where: { id: session.id },
    include: { mfaBackupCodes: { select: { id: true, usedAt: true } } },
  });
  if (!row) return null;

  const [jumlahRiwayat, sesiAktif] = await Promise.all([
    db.passwordHistory.count({ where: { userId: row.id } }),
    daftarSesiAktif(row.id),
  ]);
  const kodeSisa = row.mfaBackupCodes.filter((c) => !c.usedAt).length;

  // QR provisioning (SVG server-side — tanpa dependensi/gambar eksternal, ringan).
  let qrSvg: string | null = null;
  let secretTampil: string | null = null;
  if (bolehMfa && row.mfaSecretEncrypted && !row.mfaEnabled) {
    const secret = dekripsiSecretTotp(row.mfaSecretEncrypted);
    if (secret) {
      secretTampil = secret;
      qrSvg = await QRCode.toString(uriOtpauth(row.email, secret), {
        type: "svg",
        margin: 0,
        width: 148,
        errorCorrectionLevel: "M",
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Keamanan Akun (MFA & Kebijakan Sandi)"
        desc="Pusat kredensial: kata sandi scrypt berkebijakan P23, MFA TOTP RFC 6238 untuk peran berprivileged, kode cadangan sekali-pakai, dan jejak audit penuh (ADR-047)."
      />

      {wajib || session.mustChangePassword ? (
        <Alert kind="warning">
          <b>Wajib ganti sandi.</b> Akun Anda ditandai untuk mengganti sandi sebelum dapat membuka
          halaman lain. Gunakan formulir di bawah — sistem akan melepas penandaan setelah sandi baru
          memenuhi kebijakan.
        </Alert>
      ) : null}
      {err && PESAN_ERR[err] ? (
        <Alert kind="error">
          {PESAN_ERR[err]}
          {err === "kebijakan" && rincian ? (
            <span className="block mt-1 text-xs">Rincian: {decodeURIComponent(rincian)}</span>
          ) : null}
        </Alert>
      ) : null}
      {!err && ok && PESAN_OK[ok] ? <Alert kind="success">{PESAN_OK[ok]}</Alert> : null}
      {!err && ok === "sesi_lain" ? (
        <Alert kind="success">
          {n ?? "0"} perangkat lain dicabut — hanya perangkat yang Anda pakai sekarang yang tetap masuk.
        </Alert>
      ) : null}
      {mfa === "siap" ? (
        <Alert kind="info">
          Secret MFA dibuat (terenkripsi). Pindai QR dengan aplikasi autentikator, lalu konfirmasi kode
          6 digit untuk mengaktifkan.
        </Alert>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Status MFA"
          value={row.mfaEnabled ? "AKTIF (TOTP)" : bolehMfa ? "Belum aktif" : "N/A — peran non-privileged"}
          sub={row.mfaEnabled ? `Aktif sejak ${tanggalWaktu(row.mfaConfirmedAt)}` : "MFA wajib disarankan untuk DIREKTUR/FINANCE"}
          accent={row.mfaEnabled ? "emerald" : "navy"}
        />
        <KpiCard
          label="Sandi terakhir diubah"
          value={row.passwordUpdatedAt ? tanggalWaktu(row.passwordUpdatedAt) : "—"}
          sub={`Algoritma ${row.passwordAlgo} · ${jumlahRiwayat} riwayat tersimpan`}
          accent="gold"
        />
        <KpiCard
          label="Kode cadangan tersisa"
          value={row.mfaEnabled ? `${kodeSisa} / 8` : "—"}
          sub={row.mfaEnabled ? "Sekali-pakai, hash-only di DB" : "Aktifkan MFA untuk mendapatkan kode cadangan"}
          accent={row.mfaEnabled && kodeSisa <= 2 ? "rose" : "navy"}
        />
        <KpiCard
          label="Kebijakan sandi"
          value={`P23 · ≥ ${SANDI_MIN_PANJANG} karakter`}
          sub="Huruf besar + kecil + angka; bukan email/nama; anti pakai-ulang 3 riwayat"
          accent="gold"
        />
        <KpiCard
          label="Perangkat & sesi aktif"
          value={`${sesiAktif.length}`}
          sub="Token signed hash-only di DB; masa berlaku 12 jam"
          accent={sesiAktif.length > 3 ? "rose" : "emerald"}
        />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Ganti Kata Sandi (P23)"
            desc="Diverifikasi server: sandi lama, kebijakan kompleksitas, dan anti pakai-ulang (aktif + 3 riwayat). Semua event teraudit (PASSWORD_CHANGED)."
          />
          <form action={gantiKataSandi} className="space-y-3 px-5 py-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="sandiLama">
                Sandi saat ini
              </label>
              <input
                id="sandiLama"
                name="sandiLama"
                type="password"
                autoComplete="current-password"
                required
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zamrud-500/60"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="sandiBaru">
                  Sandi baru
                </label>
                <input
                  id="sandiBaru"
                  name="sandiBaru"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zamrud-500/60"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="konfirmasi">
                  Ketik ulang
                </label>
                <input
                  id="konfirmasi"
                  name="konfirmasi"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zamrud-500/60"
                />
              </div>
            </div>
            <ul className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 ring-1 ring-slate-200">
              <li>• Minimal {SANDI_MIN_PANJANG} karakter (disarankan ≥ 14)</li>
              <li>• Wajib ada huruf besar, huruf kecil, dan angka</li>
              <li>• Tidak memuat email atau nama Anda</li>
              <li>• Tidak sama dengan 3 sandi terakhir (riwayat append-only)</li>
            </ul>
            <button type="submit" className="btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-bold">
              Ganti Sandi
            </button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="MFA TOTP (Autentikator)"
            desc="RFC 6238 murni Node crypto — tanpa dependensi baru. Secret terenkripsi AES-256-GCM; kode dipakai-ulang ditolak (anti replay)."
          />
          <div className="px-5 py-4">
            {!bolehMfa ? (
              <p className="text-sm leading-relaxed text-slate-600">
                MFA TOTP tersedia untuk peran <b>DIREKTUR</b> dan <b>FINANCE</b> (peran berprivileged yang
                menyentuh keuangan & kontrak SaaS). Peran Anda tetap dilindungi kata sandi kebijakan P23,
                rate limiting, dan audit akses.
              </p>
            ) : row.mfaEnabled ? (
              <>
                <p className="text-sm text-emerald-800">
                  <b>MFA aktif</b> — login DIREKTUR/FINANCE menuntut kode 6 digit (atau kode cadangan).
                </p>
                <BuatUlangKodeCadanganForm tersisa={kodeSisa} />
                <form action={matikanMfa} className="mt-5 border-t border-slate-100 pt-4">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="kode-matikan">
                    Matikan MFA — konfirmasi kode TOTP / kode cadangan
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="kode-matikan"
                      name="kode"
                      placeholder="123456 atau XXXX-XXXX"
                      className="w-48 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:ring-2 focus:ring-rose-500/50"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700"
                    >
                      Matikan MFA
                    </button>
                  </div>
                </form>
              </>
            ) : qrSvg && secretTampil ? (
              <>
                <div className="flex items-start gap-4">
                  <div
                    className="shrink-0 rounded-xl bg-white p-2 ring-1 ring-slate-200 [&>svg]:h-[148px] [&>svg]:w-[148px]"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-pine-900">Pindai dengan autentikator</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      Google Authenticator / Aegis / 1Password. Atau masukkan secret manual:
                    </p>
                    <code className="mt-1.5 block break-all rounded-lg bg-slate-100 px-2 py-1.5 font-mono text-[11px] text-slate-700">
                      {secretTampil}
                    </code>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      Secret di DB terenkripsi (AES-256-GCM). Setelah dikonfirmasi, sistem menghasilkan 8
                      kode cadangan sekali-pakai.
                    </p>
                  </div>
                </div>
                <KonfirmasiMfaForm />
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-slate-600">
                  Aktifkan MFA untuk melindungi akun Anda: pindai QR dengan aplikasi autentikator, masuk
                  selanjutnya menuntut kode 6 digit berganti tiap 30 detik.
                </p>
                <form action={mulaiMfa} className="mt-3">
                  <button type="submit" className="btn-zamrud rounded-xl px-4 py-2 text-sm font-bold">
                    Mulai aktifkan MFA
                  </button>
                </form>
              </>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Perangkat & Sesi Aktif (ADR-051)"
          desc="Setiap masuk menerbitkan token 256-bit bertanda tangan HMAC-SHA256 — DB hanya menyimpan hash-nya. Cabut perangkat yang tidak Anda kenali; sesi yang dicabut langsung ditolak server."
        />
        <div className="px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Maksimum 20 sesi terbaru ditampilkan · masa berlaku sesi 12 jam · semua pencabutan teraudit
              (SESSION_REVOKED / SESSION_REVOKED_OTHERS).
            </p>
            {sesiAktif.length > 1 ? (
              <form action={cabutSesiLainnyaAksi}>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
                >
                  Cabut semua perangkat lain
                </button>
              </form>
            ) : null}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-3">Perangkat</th>
                  <th className="py-2 pr-3">Token</th>
                  <th className="py-2 pr-3">Masuk via</th>
                  <th className="py-2 pr-3">Terakhir aktif</th>
                  <th className="py-2 pr-3">Berlaku s.d.</th>
                  <th className="py-2">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sesiAktif.map((s) => {
                  const ini = s.id === session.sesiId;
                  const via = s.loginVia === "totp" ? "TOTP" : s.loginVia === "kode_cadangan" ? "Kode cadangan" : "Sandi";
                  return (
                    <tr key={s.id} className="border-b border-slate-100 align-middle">
                      <td className="py-2.5 pr-3 font-semibold text-pine-900">
                        {labelPerangkat(s.userAgent)}
                        {ini ? (
                          <span className="ml-2 rounded-full bg-zamrud-100 px-2 py-0.5 text-[10px] font-bold text-zamrud-700">
                            Perangkat ini
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">{s.tokenPrefix}…</td>
                      <td className="py-2.5 pr-3 text-slate-600">{via}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{tanggalWaktu(s.lastSeenAt)}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{tanggalWaktu(s.expiresAt)}</td>
                      <td className="py-2.5">
                        {ini ? (
                          <span className="text-[11px] italic text-slate-400">sesi saat ini</span>
                        ) : (
                          <form action={cabutSesiSatuan}>
                            <input type="hidden" name="sesiPublicId" value={s.publicId} />
                            <button
                              type="submit"
                              className="rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50"
                            >
                              Cabut
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {sesiAktif.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-slate-400">
                      Tidak ada sesi aktif.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader
          title="Jejak Audit Keamanan"
          desc="Seluruh peristiwa kredensial tercatat append-only di rantai hash tenant — lihat menu Audit & Outbox."
        />
        <div className="px-5 py-4">
          <ul className="grid gap-1.5 text-xs leading-relaxed text-slate-600 sm:grid-cols-2">
            <li>• LOGIN_PASSWORD / LOGIN_MFA_TOTP / LOGIN_MFA_BACKUP — masuk berhasil (jenis faktor)</li>
            <li>• LOGIN_GAGAL — kata sandi salah</li>
            <li>• SESSION_CREATED / SESSION_ROTATED — token sesi diterbitkan / dirotasi (ADR-051)</li>
            <li>• SESSION_REVOKED / SESSION_REVOKED_OTHERS — pencabutan perangkat (logout, cabut satuan, rotasi sandi)</li>
            <li>• MFA_SETUP_STARTED / MFA_ENABLED / MFA_DISABLED / MFA_BACKUP_REGENERATED</li>
            <li>• PASSWORD_CHANGED — perubahan sandi kebijakan-P23</li>
            <li>• MFA_STATE_RUSAK — fail-closed saat secret tak dapat didekripsi</li>
          </ul>
        </div>
      </Card>
    </>
  );
}
