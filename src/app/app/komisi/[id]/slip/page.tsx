import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { tanggal, rupiah } from "@/lib/format";
import { pajakKomisi } from "@/lib/komisi";
import { label } from "@/lib/state";
import { PrintButton } from "./print-button";

export const metadata = { title: "Slip Komisi" };

// Slip komisi siap cetak (Batch 4, ADR-012) — bruto, potongan PPh 23, netto, ttd.
// Dokumen INTERNAL tenant: dicetak dari sesi ber-RBAC (komisi), bukan dokumen publik.
export default async function SlipKomisiPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("komisi");
  const { id } = await params;
  const komisiId = Number(id);
  if (!Number.isInteger(komisiId)) notFound();

  const k = await db.commission.findUnique({
    where: { id: komisiId },
    include: { agent: true, booking: { include: { departure: { include: { package: true } } } }, receipt: true },
  });
  if (!k || k.tenantId !== user.tenantId) notFound();

  const pajak = pajakKomisi(k.amount, k.agent.taxBps);
  const netto = k.amount - pajak;
  const nomor = `SLIP/${k.number.replace("KMS-", "KMS/")}`;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <a href="/app/komisi" className="text-xs font-semibold text-navy-600 underline decoration-dotted">← Kembali ke Komisi</a>
        <PrintButton />
      </div>

      <div className="slip-print rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between border-b-2 border-navy-900 pb-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-navy-950">SLIP KOMISI AGEN</p>
            <p className="mt-0.5 font-mono text-xs text-slate-500">{nomor}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-navy-950">{user.tenantName}</p>
            <p className="text-[11px] text-slate-500">Diterbitkan: {tanggal(new Date())}</p>
            <p className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
              DATA DEMO SINTETIS
            </p>
          </div>
        </div>

        {/* Pihak */}
        <div className="grid gap-4 py-5 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Dibayar kepada</p>
            <p className="mt-1 text-sm font-bold text-navy-950">{k.agent.displayName}</p>
            <p className="text-xs text-slate-500">Kode agen {k.agent.code}{k.agent.phone ? ` · ${k.agent.phone}` : ""}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Status slip</p>
            <p className="mt-1 text-sm font-bold text-navy-950">{label(k.status)}</p>
            <p className="text-xs text-slate-500">{k.status === "paid" ? `Dibayar ${tanggal(k.paidAt)}` : "Belum diproses payout"}</p>
          </div>
        </div>

        {/* Rincian */}
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            <tr><td className="py-2 text-slate-500">Booking</td><td className="py-2 text-right font-mono font-bold text-navy-900">{k.booking.code}</td></tr>
            <tr><td className="py-2 text-slate-500">Paket / Keberangkatan</td><td className="py-2 text-right">{k.booking.departure.package.name} · {k.booking.departure.code}</td></tr>
            <tr><td className="py-2 text-slate-500">Receipt terekonsiliasi</td><td className="py-2 text-right font-mono">{k.receipt?.number ?? "—"}</td></tr>
            <tr><td className="py-2 text-slate-500">Basis komisi</td><td className="py-2 text-right">{rupiah(k.basisAmount)}</td></tr>
            <tr><td className="py-2 text-slate-500">Rate</td><td className="py-2 text-right">{k.rateBps ? `${(k.rateBps / 100).toLocaleString("id-ID")}%${k.tierName ? ` (tingkatan ${k.tierName})` : ""}` : "Nominal tetap"}</td></tr>
            <tr className="bg-slate-50"><td className="py-2 font-bold text-navy-950">Komisi bruto</td><td className="py-2 text-right font-bold">{rupiah(k.amount)}</td></tr>
            <tr><td className="py-2 text-slate-500">Potongan PPh 23 ({(k.agent.taxBps / 100).toLocaleString("id-ID")}%)</td><td className="py-2 text-right text-rose-700">− {rupiah(pajak)}</td></tr>
            <tr className="border-t-2 border-navy-900"><td className="py-2 font-extrabold text-navy-950">Netto diterima agen</td><td className="py-2 text-right font-extrabold">{rupiah(netto)}</td></tr>
          </tbody>
        </table>

        {/* Jurnal & ref payout */}
        <div className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-[11px] text-slate-600">
          <p>Jurnal payout: <span className="font-mono">{k.journalRef ?? "— (menunggu payout)"}</span>{k.payoutRef ? <> · Ref transfer: <span className="font-mono">{k.payoutRef}</span></> : null}</p>
          <p className="mt-1">PPh 23 dipotong oleh penyelenggara dan disetorkan ke kas negara — bukti potong tersedia pada modul Pajak.</p>
        </div>

        {/* Tanda tangan */}
        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-navy-950">Penerima (Agen)</p>
            <div className="mt-14 border-t border-slate-400 pt-1 text-[11px] text-slate-500">{k.agent.displayName}</div>
          </div>
          <div>
            <p className="text-xs font-bold text-navy-950">Mengetahui (Finance)</p>
            <div className="mt-14 border-t border-slate-400 pt-1 text-[11px] text-slate-500">{user.tenantName}</div>
          </div>
        </div>

        <p className="mt-6 text-[10px] leading-relaxed text-slate-400">
          Slip ini dibuat otomatis oleh MHUTU dari akrual komisi yang bersumber dari penerimaan terekonsiliasi
          (double-entry, append-only). Nomor referensi {nomor} — dilakukan pada {tanggal(new Date())} oleh {user.name}.
        </p>
      </div>
    </div>
  );
}
