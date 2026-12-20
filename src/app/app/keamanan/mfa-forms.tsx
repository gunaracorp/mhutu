"use client";

import { useActionState } from "react";
import { konfirmasiMfa, buatUlangKodeCadangan, type StatusMfa } from "./actions";

// Batch 11 (ADR-047) — form MFA client dengan useActionState (React 19).
// Kode cadangan dirender HANYA pada respons aksi yang membuatnya — tidak pernah
// tersimpan plaintext, tidak pernah lewat URL, tidak ada di cache GET.

const AWAL: StatusMfa = { ok: false };

const PESAN_ERR: Record<string, string> = {
  peran: "MFA hanya untuk peran DIREKTUR / FINANCE.",
  mulai: "Provisioning MFA belum dimulai atau MFA belum aktif.",
  aktif: "MFA sudah aktif.",
  rusak: "Secret MFA rusak / tidak dapat didekripsi — hubungi pemilik sistem.",
  format: "Kode harus 6 digit angka.",
  tidak_cocok: "Kode tidak cocok dengan autentikator (periksa jam perangkat, coba kode terbaru).",
  replay: "Kode sudah dipakai — tunggu kode berikutnya (±30 detik).",
};

function DaftarKode({ kode }: { kode: string[] }) {
  return (
    <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
        Kode cadangan sekali-pakai — tampilkan SEKALI ini saja
      </p>
      <p className="mt-1 text-[11px] text-amber-700">
        Simpan di tempat aman (password manager / cetak). DB hanya menyimpan hash; kode ini tidak dapat
        ditampilkan lagi. Setiap kode hanya bisa dipakai satu kali saat login.
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {kode.map((k) => (
          <code key={k} className="rounded-lg bg-white px-2 py-1 text-center font-mono text-sm font-bold text-slate-800 ring-1 ring-amber-200">
            {k}
          </code>
        ))}
      </div>
    </div>
  );
}

export function KonfirmasiMfaForm() {
  const [state, formAction, pending] = useActionState(konfirmasiMfa, AWAL);
  return (
    <form action={formAction} className="mt-3">
      <label className="text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="kode-konfirmasi">
        Kode 6 digit dari autentikator
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="kode-konfirmasi"
          name="kode"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          className="w-40 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:ring-2 focus:ring-zamrud-500/60"
        />
        <button
          type="submit"
          disabled={pending}
          className="btn-primary rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-60"
        >
          {pending ? "Memeriksa..." : "Aktifkan MFA"}
        </button>
      </div>
      {state.err ? (
        <p className="mt-2 text-xs font-semibold text-rose-700">{PESAN_ERR[state.err] ?? "Gagal — coba lagi."}</p>
      ) : null}
      {state.ok && state.kodeCadangan ? <DaftarKode kode={state.kodeCadangan} /> : null}
    </form>
  );
}

export function BuatUlangKodeCadanganForm({ tersisa }: { tersisa: number }) {
  const [state, formAction, pending] = useActionState(buatUlangKodeCadangan, AWAL);
  return (
    <form action={formAction} className="mt-3">
      <p className="text-xs text-slate-500">
        Kode cadangan tersisa: <b>{tersisa}</b> dari 8. Membuat ulang MENONAKTIFKAN seluruh kode lama.
      </p>
      <label className="mt-2 block text-xs font-bold uppercase tracking-wide text-slate-600" htmlFor="kode-regen">
        Konfirmasi kode TOTP saat ini
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="kode-regen"
          name="kode"
          inputMode="numeric"
          placeholder="123456"
          className="w-40 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm tracking-widest outline-none focus:ring-2 focus:ring-zamrud-500/60"
        />
        <button
          type="submit"
          disabled={pending}
          className="btn-ghost rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-slate-300 disabled:opacity-60"
        >
          {pending ? "Memproses..." : "Buat ulang kode"}
        </button>
      </div>
      {state.err ? (
        <p className="mt-2 text-xs font-semibold text-rose-700">{PESAN_ERR[state.err] ?? "Gagal — coba lagi."}</p>
      ) : null}
      {state.ok && state.kodeCadangan ? <DaftarKode kode={state.kodeCadangan} /> : null}
    </form>
  );
}
