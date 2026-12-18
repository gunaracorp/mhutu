import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, ProgressBar } from "@/components/ui";
import { tanggal, tanggalWaktu } from "@/lib/format";
import { KUNCI_CONFIG, versiEfektif } from "@/lib/config";
import { tandaiOnboarding, tambahVersiConfig } from "./actions";

export const metadata = { title: "Pengaturan" };

export default async function PengaturanPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("pengaturan");
  const { err } = await searchParams;
  const now = new Date();

  const [configs, onboarding] = await Promise.all([
    db.configItem.findMany({ where: { tenantId: user.tenantId }, orderBy: [{ key: "asc" }, { version: "asc" }] }),
    db.onboardingTask.findMany({ where: { tenantId: user.tenantId }, orderBy: { step: "asc" } }),
  ]);

  const keysAktif = Array.from(new Set([...KUNCI_CONFIG.map((k) => k.key), ...configs.map((c) => c.key)]));
  const pesanErr: Record<string, string> = {
    isi: "Kunci dan nilai wajib diisi.",
    int: "Nilai wajib bilangan bulat untuk tipe int.",
    bool: "Nilai bool hanya true/false.",
    peran: "Aksi dijaga peran.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
  };

  const doneCount = onboarding.filter((t) => t.done).length;

  return (
    <>
      <PageHeader
        title="Pengaturan Tenant"
        desc="Konfigurasi berversi — koreksi tidak pernah mengubah nilai lama, selalu versi baru dengan tanggal efektif (F003). Termasuk checklist onboarding terstruktur (F051)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Config berversi */}
        <div className="lg:col-span-3 space-y-5">
          {keysAktif.map((key) => {
            const meta = KUNCI_CONFIG.find((k) => k.key === key);
            const efektif = versiEfektif(configs, key, now);
            const riwayat = configs.filter((c) => c.key === key).sort((a, b) => b.version - a.version);
            return (
              <Card key={key}>
                <CardHeader
                  title={<span className="font-mono">{key}</span>}
                  desc={meta?.desc ?? "Konfigurasi kustom tenant"}
                  action={efektif ? <Badge s="aktif" /> : <Badge s="belum_ada" />}
                />
                <div className="px-5 py-4">
                  <p className="text-sm">
                    <span className="font-semibold text-navy-900">Nilai efektif:</span>{" "}
                    <span className="font-mono text-emerald-700">{efektif?.value ?? meta?.defaultValue ?? "—"}</span>
                    {efektif ? (
                      <span className="text-xs text-slate-500">
                        {" "}· v{efektif.version} · efektif {tanggal(efektif.effectiveFrom)} · oleh {efektif.updatedByName}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500"> · belum diatur (memakai bawaan MHUTU)</span>
                    )}
                  </p>
                  {riwayat.length > 0 ? (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] font-bold text-navy-900">Riwayat versi ({riwayat.length})</summary>
                      <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-100">
                        {riwayat.map((r) => {
                          const aktif = efektif?.version === r.version;
                          return (
                            <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                              <span className="font-mono font-bold text-navy-900">v{r.version}</span>
                              <span className="font-mono text-slate-700">{r.value}</span>
                              <span className="text-slate-400">efektif {tanggal(r.effectiveFrom)}</span>
                              <span>{aktif ? <Badge s="aktif" /> : <span className="text-[10px] text-slate-400">riwayat</span>}</span>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  ) : null}
                  {/* Form versi baru */}
                  <details className="mt-3">
                    <summary className="cursor-pointer text-[11px] font-bold text-navy-900">+ Tambah versi baru</summary>
                    <form action={tambahVersiConfig} className="mt-2 grid gap-2 sm:grid-cols-5">
                      <input type="hidden" name="key" value={key} />
                      <input type="hidden" name="valueType" value={meta?.valueType ?? "text"} />
                      <input name="value" className="input sm:col-span-2" placeholder={meta?.defaultValue ?? "nilai baru"} />
                      <input name="effectiveFrom" type="date" className="input" />
                      <input name="note" className="input sm:col-span-1" placeholder="catatan" />
                      <button type="submit" className="btn-primary btn-sm sm:col-span-1">Simpan versi</button>
                    </form>
                  </details>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Onboarding F051 */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader
              title="Onboarding terstruktur (F051)"
              desc="Langkah aktivasi baku per tenant — setiap penuntasan tercatat di audit."
              action={<span className="text-xs font-bold text-navy-900">{doneCount}/{onboarding.length}</span>}
            />
            <div className="px-5 pt-4"><ProgressBar value={doneCount} max={Math.max(1, onboarding.length)} /></div>
            <div className="divide-y divide-slate-100">
              {onboarding.map((t) => (
                <div key={t.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-navy-950">
                      <span className="font-mono text-[10px] text-slate-400">{t.code}</span> {t.title}
                    </p>
                    <p className="text-xs text-slate-500">{t.desc}</p>
                    {t.done ? (
                      <p className="mt-0.5 text-[11px] text-emerald-700">selesai {tanggalWaktu(t.doneAt)} oleh {t.doneBy}</p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-400">disarankan: {t.roleHint ?? "DIREKTUR"}</p>
                    )}
                  </div>
                  <form action={tandaiOnboarding}>
                    <input type="hidden" name="taskId" value={t.id} />
                    <input type="hidden" name="done" value={t.done ? "0" : "1"} />
                    <button type="submit" className={t.done ? "btn-ghost btn-sm" : "btn-emerald btn-sm"}>
                      {t.done ? "Buka ulang" : "Tandai selesai"}
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
