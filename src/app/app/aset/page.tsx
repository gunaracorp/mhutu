// Batch 9 (ADR-038) — Aset tetap & penyusutan garis lurus, deterministik.
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, Alert, Badge, EmptyState } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { daftarAset, jalankanPenyusutan, hapuskanAset } from "./actions";

export const metadata = { title: "Aset Tetap & Penyusutan" };

export default async function AsetPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("aset");
  const { err, ok } = await searchParams;

  const aset = await db.fixedAsset.findMany({
    where: { tenantId: user.tenantId },
    orderBy: [{ status: "asc" }, { code: "asc" }],
  });
  const runs = await db.depreciationRun.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { period: "desc" },
    take: 12,
  });

  const aktif = aset.filter((a) => a.status === "aktif");
  const bebanBulanan = aktif.reduce((s, a) => s + a.monthlyAmount, 0);
  const akumulasiDepresiasi = runs.reduce((s, r) => s + r.totalAmount, 0);
  const nilaiBukuKas = aktif.reduce((s, a) => s + a.costAmount, 0) - akumulasiDepresiasi;

  const periodeSekarang = new Date().toISOString().slice(0, 7);

  return (
    <>
      <PageHeader
        title="Aset Tetap & Penyusutan"
        desc="Penyusutan garis lurus deterministik: round((perolehan − nilai sisa) / masa guna). Satu run per periode, jurnal berimbang DR Beban Penyusutan / CR Akumulasi — immutable, koreksi lewat run periode berikutnya."
      />

      {err ? (
        <div className="mb-5">
          <Alert kind="error">
            {err === "sudah_ada" ? "Periode itu sudah di-run — satu periode hanya boleh sekali (idempoten)."
              : err === "tanpa_aset" ? "Tidak ada aset aktif yang ikut periode tersebut (perolehan harus ≤ akhir periode)."
              : err === "nilai" ? "Nilai tidak sah: perolehan > 0, 0 ≤ nilai sisa < perolehan, masa guna ≥ 1 bulan."
              : err === "kode_ada" ? "Kode aset sudah terdaftar pada tenant ini."
              : err === "periode" ? "Format periode wajib YYYY-MM." : "Lengkapi isian terlebih dahulu."}
          </Alert>
        </div>
      ) : null}
      {ok ? (
        <div className="mb-5">
          <Alert kind="success">Penyusutan {ok.split("|")[0]} diposting — jurnal {ok.split("|")[1]} berimbang tercatat di audit trail.</Alert>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Aset aktif" value={`${aktif.length} / ${aset.length}`} accent="navy" sub="status aktif" />
        <KpiCard label="Beban penyusutan / bulan" value={rupiah(bebanBulanan)} accent="gold" sub="Σ monthlyAmount aset aktif" />
        <KpiCard label="Akumulasi penyusutan" value={rupiah(akumulasiDepresiasi)} accent="navy" sub={`${runs.length} run tercatat`} />
        <KpiCard label="Nilai buku (est.)" value={rupiah(nilaiBukuKas)} accent="emerald" sub="perolehan aktif − akumulasi" />
      </div>

      {/* Form aset baru */}
      <details className="card mb-6 overflow-hidden">
        <summary className="cursor-pointer select-none px-5 py-4 text-sm font-bold text-navy-900 hover:bg-slate-50">+ Daftarkan aset tetap</summary>
        <form action={daftarAset} className="grid gap-4 border-t border-slate-100 px-5 py-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label" htmlFor="fa-code">Kode aset *</label>
            <input id="fa-code" name="code" className="input" placeholder="AS-2026-001" required />
          </div>
          <div>
            <label className="label" htmlFor="fa-name">Nama aset *</label>
            <input id="fa-name" name="name" className="input" placeholder="Bus 44 kursi — B 901 MUH" required />
          </div>
          <div>
            <label className="label" htmlFor="fa-cat">Kategori</label>
            <select id="fa-cat" name="category" className="input">
              <option value="kendaraan">Kendaraan</option>
              <option value="bangunan">Bangunan</option>
              <option value="peralatan">Peralatan</option>
              <option value="inventaris_kantor">Inventaris kantor</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="fa-acq">Tanggal perolehan *</label>
            <input id="fa-acq" name="acquiredAt" type="date" className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="fa-cost">Nilai perolehan (Rp) *</label>
            <input id="fa-cost" name="costAmount" type="number" min={1} className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="fa-salv">Nilai sisa (Rp)</label>
            <input id="fa-salv" name="salvageAmount" type="number" min={0} className="input" defaultValue={0} />
          </div>
          <div>
            <label className="label" htmlFor="fa-life">Masa guna (bulan) *</label>
            <input id="fa-life" name="usefulLifeMonths" type="number" min={1} max={600} className="input" required />
          </div>
          <div>
            <label className="label" htmlFor="fa-note">Catatan</label>
            <input id="fa-note" name="note" className="input" placeholder="Bukti kepemilikan: BPKB/voucher" />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" className="btn-primary">Simpan aset</button>
            <p className="mt-2 text-xs text-slate-500">Registrasi validasi di server: perolehan &gt; 0, 0 ≤ sisa &lt; perolehan, masa guna 1–600 bulan.</p>
          </div>
        </form>
      </details>

      {/* Run penyusutan */}
      <Card className="mb-6">
        <CardHeader title="Run penyusutan bulanan" desc="Idempoten per periode — hanya aset aktif dengan perolehan ≤ akhir periode yang ikut." />
        <div className="flex flex-wrap items-end gap-3 px-5 pb-4">
          <form action={jalankanPenyusutan} className="flex items-end gap-2">
            <div>
              <label className="label" htmlFor="dep-period">Periode (YYYY-MM)</label>
              <input id="dep-period" name="period" className="input !w-36" placeholder={periodeSekarang} defaultValue={periodeSekarang} required />
            </div>
            <button type="submit" className="btn-primary">Jalankan penyusutan</button>
          </form>
        </div>
        {runs.length > 0 ? (
          <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
            <table className="table-base">
              <thead><tr><th>Periode</th><th>Aset</th><th className="text-right">Total beban</th><th>Jurnal</th><th>Oleh</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs font-bold">{r.period}</td>
                    <td className="text-sm">{r.assetCount}</td>
                    <td className="text-right text-sm font-bold">{rupiah(r.totalAmount)}</td>
                    <td className="font-mono text-xs text-slate-600">{r.journalNumber ?? "—"}</td>
                    <td className="text-xs text-slate-600">{r.createdByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="border-t border-slate-100 px-5 py-6"><EmptyState title="Belum ada run penyusutan" desc="Jalankan run pertama untuk memposting jurnal beban periode ini." /></div>
        )}
      </Card>

      {/* Daftar aset */}
      <Card className="mb-6">
        <CardHeader title="Daftar aset tetap" desc={`${aset.length} aset — penyusutan berhenti otomatis saat dihapuskan`} />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr><th>Kode</th><th>Aset</th><th>Kategori</th><th>Perolehan</th><th className="text-right">Nilai perolehan</th><th className="text-right">Sisa</th><th className="text-right">Bulan</th><th className="text-right">Beban/bln</th><th>Status</th><th className="text-right">Aksi</th></tr>
            </thead>
            <tbody>
              {aset.map((a) => (
                <tr key={a.id}>
                  <td className="font-mono text-xs font-bold text-navy-950">{a.code}</td>
                  <td className="text-sm font-semibold">{a.name}</td>
                  <td className="text-xs text-slate-600">{a.category}</td>
                  <td className="text-xs text-slate-600">{tanggal(a.acquiredAt)}</td>
                  <td className="text-right text-sm">{rupiah(a.costAmount)}</td>
                  <td className="text-right text-sm text-slate-600">{rupiah(a.salvageAmount)}</td>
                  <td className="text-right text-xs">{a.usefulLifeMonths}</td>
                  <td className="text-right text-sm font-bold">{rupiah(a.monthlyAmount)}</td>
                  <td><Badge s={a.status === "aktif" ? "selesai" : "ditolak"} /></td>
                  <td>
                    {a.status === "aktif" ? (
                      <form action={hapuskanAset}>
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="btn-danger btn-sm">Hapuskan</button>
                      </form>
                    ) : <span className="text-xs text-slate-400">—</span>}
                  </td>
                </tr>
              ))}
              {aset.length === 0 ? <tr><td colSpan={10} className="text-center text-sm text-slate-500">Belum ada aset tetap terdaftar.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-038): monthlyAmount disimpan sebagai SNAPSHOT saat registrasi agar halaman, CSV, dan script
        verifikasi selalu memakai angka yang sama. Akumulasi penyusutan memakai akun kontra-aset 1-1400 sehingga neraca
        saldo tetap seimbang. Aset dihapuskan tidak memicu jurnal pembalik otomatis — disposisi aset menyusul dengan approval.
      </p>
    </>
  );
}
