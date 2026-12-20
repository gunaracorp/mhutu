import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { tanggal } from "@/lib/format";
import { rekapSpt23 } from "@/lib/komisi";
import { PrintButton } from "./print-button";

export const metadata = { title: "Cetak SPT Masa PPh 23" };
export const dynamic = "force-dynamic";

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Print-view SPT Masa PPh 23 (Batch 8, ADR-036) — format UMUM MHUTU, BUKAN
// format resmi DJP. Dokumen internal tenant: dibuka dari sesi ber-RBAC (pajak
// = FINANCE/DIREKTUR), dicetak via window.print(), tanpa dependensi PDF baru.
export default async function CetakSpt23Page({
  searchParams,
}: {
  searchParams: Promise<{ masa?: string; tahun?: string }>;
}) {
  const user = await requireUser("pajak");
  const sp = await searchParams;
  const tahun = Math.min(Math.max(Number(sp.tahun) || new Date().getFullYear(), 2000), 2100);
  const masaNum = Math.min(Math.max(Number(sp.masa) || new Date().getMonth() + 1, 1), 12);
  const masaStr = `${tahun}-${String(masaNum).padStart(2, "0")}`;

  const semua = await rekapSpt23(db, user.tenantId, tahun);
  const baris = semua.filter((r) => r.masa === masaStr);

  const totalBruto = baris.reduce((s, r) => s + r.bruto, 0);
  const totalPph = baris.reduce((s, r) => s + r.pph, 0);
  const totalBukti = baris.reduce((s, r) => s + r.buktiCount, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <a href="/app/pajak" className="text-xs font-semibold text-pine-600 underline decoration-dotted">
          ← Kembali ke Pajak
        </a>
        <PrintButton />
      </div>

      <div className="slip-print rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between border-b-2 border-pine-900 pb-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-pine-950">REKAP SPT MASA PPh 23</p>
            <p className="mt-0.5 text-sm text-slate-600">
              Masa {BULAN[masaNum - 1]} {tahun} — format umum internal MHUTU
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-pine-950">{user.tenantName}</p>
            <p className="text-[11px] text-slate-500">Dicetak: {tanggal(new Date())}</p>
            <p className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
              FORMAT UMUM — BUKAN FORMAT RESMI DJP
            </p>
          </div>
        </div>

        {baris.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Tidak ada payout komisi pada masa {BULAN[masaNum - 1]} {tahun}.
          </p>
        ) : (
          <table className="mt-5 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <th className="py-2">NPWP Agen</th>
                <th>Nama Agen</th>
                <th className="text-center">Jml Bukti</th>
                <th className="text-right">Bruto (Rp)</th>
                <th className="text-right">PPh 23 Dipotong (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {baris.map((r) => (
                <tr key={`${r.masa}|${r.agentCode}`} className="border-b border-slate-100">
                  <td className="py-2 font-mono text-xs">{r.npwp ?? <span className="text-rose-600 font-sans font-semibold">belum diisi</span>}</td>
                  <td className="font-semibold text-slate-800">{r.agentName} <span className="text-slate-400 font-normal">({r.agentCode})</span></td>
                  <td className="text-center">{r.buktiCount}</td>
                  <td className="text-right">{r.bruto.toLocaleString("id-ID")}</td>
                  <td className="text-right">{r.pph.toLocaleString("id-ID")}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-pine-900 font-bold">
                <td colSpan={2} className="py-2.5">TOTAL</td>
                <td className="text-center">{totalBukti}</td>
                <td className="text-right">{totalBruto.toLocaleString("id-ID")}</td>
                <td className="text-right">{totalPph.toLocaleString("id-ID")}</td>
              </tr>
            </tbody>
          </table>
        )}

        <div className="mt-8 border-t border-slate-200 pt-4 text-[11px] leading-relaxed text-slate-500">
          <p>
            Rekapitulasi atas komisi agen berstatus dibayar (PAID) pada masa pajak terpilih; PPh 23
            dipotong saat payout sesuai tarif per agen (jasa pialang). Dokumen ini membantu penyiapan
            SPT Masa PPh 23 — pemfilteran data per masa bersifat transparan dan dapat diperiksa ulang
            dari ledger.
          </p>
          <p className="mt-2 font-semibold text-slate-600">
            Penyataan: format umum internal MHUTU — BUKAN format resmi DJP. SPT Masa resmi tetap
            dibuat pada kanal DJP. Data demo sintetis.
          </p>
          <div className="mt-8 flex justify-between text-slate-600">
            <span>Disusun oleh: {user.name} ({user.role})</span>
            <span>Mengetahui: ______________________</span>
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-slate-400 print:hidden">
        Tautan cepat masa lain:
        {BULAN.map((b, i) => (
          <a key={b} href={`/app/pajak/spt23/cetak?masa=${i + 1}&tahun=${tahun}`} className="ml-1.5 underline decoration-dotted">
            {i + 1}
          </a>
        ))}
      </p>
    </div>
  );
}
