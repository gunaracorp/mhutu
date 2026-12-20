import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Alert, Badge } from "@/components/ui";
import { tanggal } from "@/lib/format";
import TanyaClient from "./TanyaClient";
import { eksekusiTindakan, setujuiTindakan, tolakTindakan, usulkanTindakan } from "./actions";

export const metadata = { title: "Tanya Data" };

export default async function TanyaPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("tanya");
  const { err } = await searchParams;

  const drafts = await db.actionDraft.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { proposedAt: "desc" },
    take: 15,
  });

  const pesanErr: Record<string, string> = {
    adr_tidak: "Usulan tidak ditemukan pada tenant aktif.",
    adr_transisi: "Transisi usulan tidak sah menurut state machine.",
    adr_peran: "Persetujuan & eksekusi usulan tindakan khusus DIREKTUR — pemisahan peran (pembuat usulan ≠ penyetuju).",
  };

  return (
    <>
      <PageHeader
        title="Tanya Data (Ask MHUTU)"
        desc="Copilot analitik read-only: jawaban deterministik dari data tenant Anda, dengan sitasi record dan penolakan aman bila peran tidak berwenang. Kini + Usulan Tindakan (F048): mesin aturan mengusulkan, manusia menyetujui."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      {/* ===== Batch 5 — F048 Usulan Tindakan ===== */}
      <Card className="mb-6">
        <CardHeader
          title="Usulan Tindakan — human-in-the-loop (F048)"
          desc="Aturan deterministik (tanpa LLM): R1 invoice jatuh tempo · R2 kebijakan lewat review · R3 stok di bawah titik pesan. Eksekusi hanya setelah disetujui DIREKTUR."
          action={
            <form action={usulkanTindakan}>
              <button type="submit" className="btn-primary btn-sm">Jalankan mesin aturan</button>
            </form>
          }
        />
        {drafts.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-500">Belum ada usulan — jalankan mesin aturan.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {drafts.map((d) => (
              <div key={d.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-pine-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{d.ruleCode}</span>
                    <Badge s={d.status} />
                    <span className="text-[11px] text-slate-400">diusulkan {tanggal(d.proposedAt)}</span>
                    {d.decidedByName ? <span className="text-[11px] text-slate-400">· diputuskan {d.decidedByName} {d.decidedAt ? tanggal(d.decidedAt) : ""}</span> : null}
                  </div>
                  <p className="mt-1 text-sm font-bold text-pine-950">{d.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{d.rationale}</p>
                  {d.executedNote ? <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">hasil eksekusi: {d.executedNote}</p> : null}
                </div>
                {d.status === "diusulkan" ? (
                  <div className="flex gap-2">
                    <form action={setujuiTindakan}>
                      <input type="hidden" name="draftId" value={d.id} />
                      <button type="submit" className="btn-emerald btn-sm">Setujui (Direktur)</button>
                    </form>
                    <form action={tolakTindakan}>
                      <input type="hidden" name="draftId" value={d.id} />
                      <button type="submit" className="btn-ghost btn-sm">Tolak</button>
                    </form>
                  </div>
                ) : d.status === "disetujui" ? (
                  <form action={eksekusiTindakan}>
                    <input type="hidden" name="draftId" value={d.id} />
                    <button type="submit" className="btn-primary btn-sm">Eksekusi (Direktur)</button>
                  </form>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      <TanyaClient />
    </>
  );
}
