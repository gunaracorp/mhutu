"use client";

import { useActionState } from "react";
import { ajukanPertanyaan, type TanyaState } from "./actions";
import { CONTOH_PERTANYAAN } from "@/lib/tanya-contoh";

const AWAL: TanyaState = { pertanyaan: "", hasil: null };

export default function TanyaClient() {
  const [state, formAction, pending] = useActionState(ajukanPertanyaan, AWAL);
  const h = state.hasil;

  return (
    <div className="space-y-5">
      <form action={formAction} className="card">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <input
            name="pertanyaan"
            defaultValue={state.pertanyaan}
            className="input flex-1"
            placeholder="Tanya data bisnis Anda… cth. berapa total piutang belum lunas?"
            aria-label="Pertanyaan data"
            maxLength={300}
          />
          <button type="submit" disabled={pending} className="btn-primary btn-sm disabled:opacity-50">
            {pending ? "Menghitung…" : "Tanya"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-5 py-3">
          {CONTOH_PERTANYAAN.map((c) => (
            <button key={c} type="submit" name="pertanyaan" value={c} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-200">
              {c}
            </button>
          ))}
        </div>
      </form>

      {state.error ? (
        <div className="rounded-xl bg-rose-50 px-5 py-4 text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">{state.error}</div>
      ) : null}

      {h ? (
        <div className={`card ${h.ditolakPeran ? "ring-2 ring-rose-300" : h.intent === null ? "ring-2 ring-amber-300" : ""}`}>
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
              {h.ditolakPeran ? "Ditolak oleh kontrol peran" : h.intent === null ? "Tidak yakin — abstain" : `Intent: ${h.intent} · jawaban deterministik (aturan tetap, bukan LLM)`}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-pine-950">{h.jawaban}</p>
          </div>

          {h.angka.length > 0 ? (
            <dl className="grid gap-3 px-5 py-4 sm:grid-cols-2">
              {h.angka.map((a) => (
                <div key={a.label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <dt className="text-[11px] font-semibold uppercase text-slate-500">{a.label}</dt>
                  <dd className="mt-0.5 text-sm font-bold text-pine-950">{a.nilai}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {h.sitasi.length > 0 ? (
            <div className="border-t border-slate-100 px-5 py-4">
              <p className="text-[11px] font-bold uppercase text-slate-400">Sitasi record</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {h.sitasi.map((s) => (
                  <a key={s.publicId} href={s.href} className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 ring-1 ring-inset ring-sky-200 hover:bg-sky-100">
                    {s.label}
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-500">{h.batas}</p>
        </div>
      ) : null}

      <div className="card">
        <div className="px-5 py-4">
          <h2 className="text-sm font-bold text-pine-900">Tata kelola Tanya Data</h2>
          <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-600">
            <li>• <b>Read-only</b> — Tanya Data tidak pernah mengubah record; eksekusi mutasi hanya lewat alur persetujuan manusia (Phase 23).</li>
            <li>• <b>Tenant-scoped</b> — semua query dipagari tenantId Anda; tidak ada data lintas tenant.</li>
            <li>• <b>Role-scoped</b> — metrik keuangan menolak peran tanpa akses uang; penolakan dicatat di audit trail.</li>
            <li>• <b>Deterministik</b> — jawaban berbasis rumus tetap pada data saat ditanya; dapat direproduksi dan disitasi ke record.</li>
            <li>• <b>Abstain, bukan menebak</b> — pertanyaan di luar daftar intent dijawab &quot;tidak yakin&quot;; tidak ada halusinasi.</li>
            <li>• Tidak mengeluarkan fatwa, nasihat hukum final, atau keputusan keuangan — hanya membantu membaca data.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
