// Batch 9 (ADR-041) — HRIS privacy-first: gaji hanya DIREKTUR/FINANCE,
// presensi tanpa GPS wajib, skrining kandidat fairness-guard, payroll TER.
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, Alert, Badge } from "@/components/ui";
import { rupiah, tanggal } from "@/lib/format";
import { tambahKaryawan, catatPresensi, ajukanCuti, putuskanCuti, buatPayroll, postingPayroll, tambahKandidat, putuskanKandidat } from "./actions";

export const metadata = { title: "HRIS" };

export default async function HrisPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("hris");
  const { err, ok } = await searchParams;
  const lihatGaji = canSeeMoney(user.role);
  const hariIni = new Date();
  const hariIniStr = hariIni.toISOString().slice(0, 10);

  const employees = await db.employee.findMany({
    where: { tenantId: user.tenantId },
    include: { attendance: { orderBy: { dateStr: "desc" }, take: 5 }, leaves: { orderBy: { createdAt: "desc" }, take: 3 } },
    orderBy: { employeeNo: "asc" },
  });
  const cutiAntrean = await db.leaveRequest.findMany({
    where: { tenantId: user.tenantId, status: "menunggu" },
    include: { employee: { select: { fullName: true, employeeNo: true } } },
    orderBy: { createdAt: "asc" },
  });
  const candidates = await db.jobCandidate.findMany({
    where: { tenantId: user.tenantId },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const payrollRuns = await db.payrollRun.findMany({
    where: { tenantId: user.tenantId },
    include: { items: { include: { employee: { select: { fullName: true, employeeNo: true } } } } },
    orderBy: { period: "desc" },
    take: 12,
  });

  const aktif = employees.filter((e) => e.status === "aktif");
  const hadirHariIni = employees.filter((e) => e.attendance.some((a) => a.dateStr === hariIniStr && a.checkInAt)).length;
  const cutiMenunggu = cutiAntrean.length;
  const totalGaji = aktif.reduce((s, e) => s + e.baseSalaryAmount, 0);

  const pesanErr: Record<string, string> = {
    isi: "Lengkapi isian terlebih dahulu.",
    nilai: "Nilai di luar rentang yang sah.",
    kode_ada: "Nomor karyawan sudah terdaftar.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif (perlindungan IDOR).",
    consent: "Lokasi hanya dicatat bila persetujuan eksplisit dicentang (privacy-first).",
    tanggal: "Tanggal akhir sebelum tanggal awal.",
    status_final: "Status sudah final — keputusan tidak dapat diubah.",
    rbac: "Modul gaji hanya untuk DIREKTUR/FINANCE (deny-by-default).",
    periode: "Format periode wajib YYYY-MM.",
    sudah_ada: "Payroll periode itu sudah ada (unik per periode).",
    tanpa_karyawan: "Belum ada karyawan aktif.",
  };

  return (
    <>
      <PageHeader
        title="HRIS — Privasi Dulu (F020 · F021 · F022)"
        desc="Presensi tanpa GPS wajib (lokasi bebas-teks + consent eksplisit), cuti dengan hari inklusif divalidasi server, payroll dengan jurnal berimbang, dan skrining kandidat deterministik yang HANYA memakai atribut pekerjaan — tanpa usia/gender/agama (fairness guard diuji)."
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}
      {ok ? (
        <div className="mb-5">
          <Alert kind="success">{`Payroll ${ok.split("|")[0]} diposting — jurnal ${ok.split("|")[1]} berimbang (DR Beban Gaji / CR Utang PPh 21 + CR Kas).`}</Alert>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Karyawan aktif" value={aktif.length} sub={`${employees.length} total terdaftar`} accent="navy" />
        <KpiCard label="Hadir hari ini" value={`${hadirHariIni}/${aktif.length}`} sub={hariIniStr} accent="emerald" />
        <KpiCard label="Cuti menunggu" value={cutiMenunggu} sub="antrean persetujuan" accent="gold" />
        {lihatGaji ? (
          <KpiCard label="Gaji pokok / bulan" value={rupiah(totalGaji)} sub="hanya DIREKTUR/FINANCE dapat melihat" accent="rose" />
        ) : (
          <KpiCard label="Data gaji" value="tersembunyi" sub="peran Anda tidak berhak (deny-by-default)" accent="rose" />
        )}
      </div>

      {/* ===== Karyawan + presensi ===== */}
      <Card className="mb-6">
        <CardHeader title="Karyawan & presensi" desc="Satu rekam presensi per karyawan per hari (unik). Lokasi bebas-teks — TIDAK ada koordinat mentah; consent wajib sebelum dicatat." />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr><th>No.</th><th>Nama</th><th>Posisi</th><th>Departemen</th><th>Ikatan</th><th>Masuk</th>{lihatGaji ? <th className="text-right">Gaji pokok</th> : null}<th>Presensi terakhir</th><th className="text-right">Presensi hari ini</th></tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <tr key={e.id}>
                  <td className="font-mono text-xs font-bold text-pine-950">{e.employeeNo}</td>
                  <td className="text-sm font-semibold">{e.fullName}</td>
                  <td className="text-xs text-slate-600">{e.position}</td>
                  <td className="text-xs text-slate-600">{e.department}</td>
                  <td className="text-xs text-slate-600">{e.employmentType}</td>
                  <td className="text-xs text-slate-600">{tanggal(e.joinDate)}</td>
                  {lihatGaji ? <td className="text-right text-sm font-bold">{rupiah(e.baseSalaryAmount)}<span className="block text-[10px] font-normal text-slate-400">TER {e.pph21TerBps} bps</span></td> : null}
                  <td className="text-[11px] text-slate-500">
                    {e.attendance.length === 0 ? "—" : e.attendance.slice(0, 2).map((a) => (
                      <p key={a.id}>{a.dateStr}: {a.checkInAt ? "✓ masuk" : ""}{a.checkOutAt ? " ✓ pulang" : ""}{!a.checkInAt && !a.checkOutAt ? "—" : ""} <span className="text-slate-400">({a.method})</span></p>
                    ))}
                  </td>
                  <td>
                    <form action={catatPresensi} className="flex items-center justify-end gap-1">
                      <input type="hidden" name="employeeId" value={e.id} />
                      <input type="hidden" name="dateStr" value={hariIniStr} />
                      <select name="jenis" className="input !w-20 !px-1.5 !py-1 text-[11px]" aria-label={`Jenis presensi ${e.fullName}`}>
                        <option value="in">Masuk</option>
                        <option value="out">Pulang</option>
                      </select>
                      <select name="method" className="input !w-20 !px-1.5 !py-1 text-[11px]" aria-label={`Metode ${e.fullName}`}>
                        <option value="manual">manual</option>
                        <option value="QR">QR</option>
                      </select>
                      <button type="submit" className="btn-ghost btn-sm">Catat</button>
                    </form>
                  </td>
                </tr>
              ))}
              {employees.length === 0 ? <tr><td colSpan={lihatGaji ? 9 : 8} className="text-center text-sm text-slate-500">Belum ada karyawan terdaftar.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <details className="border-t border-slate-100 px-5 py-4">
          <summary className="cursor-pointer text-sm font-bold text-pine-900">+ Daftarkan karyawan</summary>
          <form action={tambahKaryawan} className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <input name="employeeNo" className="input text-xs" placeholder="No. karyawan (KRY-001) *" required />
            <input name="fullName" className="input text-xs" placeholder="Nama lengkap *" required />
            <input name="position" className="input text-xs" placeholder="Posisi *" required />
            <select name="department" className="input text-xs">
              <option value="operasional">Operasional</option>
              <option value="keuangan">Keuangan</option>
              <option value="pemasaran">Pemasaran</option>
              <option value="umum">Umum</option>
            </select>
            <select name="employmentType" className="input text-xs">
              <option value="tetap">Tetap</option>
              <option value="kontrak">Kontrak</option>
              <option value="magang">Magang</option>
            </select>
            <input name="joinDate" type="date" className="input text-xs" required />
            {lihatGaji ? (
              <>
                <input name="baseSalaryAmount" type="number" min={0} className="input text-xs" placeholder="Gaji pokok (Rp)" />
                <input name="pph21TerBps" type="number" min={0} max={10000} className="input text-xs" placeholder="TER bps (dari tabel resmi)" />
              </>
            ) : null}
            <input name="bankAccountMasked" className="input text-xs" placeholder="Rek bank ter-mask ****1234" />
            <input name="npwpMasked" className="input text-xs" placeholder="NPWP ter-mask" />
            <button type="submit" className="btn-primary btn-sm">Simpan karyawan</button>
            <p className="text-[11px] text-slate-500 sm:col-span-3 lg:col-span-4">
              Identitas sensitif hanya disimpan ter-mask. Tarif TER diisi dari tabel resmi yang berlaku oleh pengguna — sistem tidak menebak pajak.
            </p>
          </form>
        </details>
      </Card>

      {/* ===== Cuti ===== */}
      <Card className="mb-6">
        <CardHeader title="Cuti" desc="Hari inklusif dihitung server; keputusan teraudit. Antrean hanya tampil ke peran HRIS." />
        <div className="grid gap-4 px-5 pb-4 lg:grid-cols-2">
          <form action={ajukanCuti} className="grid gap-2 rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">+ Ajukan cuti</p>
            <select name="employeeId" className="input text-xs" required>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.employeeNo} — {e.fullName}</option>)}
            </select>
            <select name="kind" className="input text-xs">
              <option value="tahunan">Tahunan</option>
              <option value="sakit">Sakit</option>
              <option value="unpaid">Unpaid</option>
              <option value="lainnya">Lainnya</option>
            </select>
            <div className="flex gap-2">
              <input name="startDate" type="date" className="input text-xs" required />
              <input name="endDate" type="date" className="input text-xs" required />
            </div>
            <input name="note" className="input text-xs" placeholder="Catatan (opsional)" />
            <button type="submit" className="btn-ghost btn-sm">Ajukan</button>
          </form>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Antrean persetujuan ({cutiMenunggu})</p>
            {cutiAntrean.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Tidak ada pengajuan menunggu.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {cutiAntrean.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                    <span className="text-xs"><b>{c.employee.fullName}</b> — {c.kind} {c.days} hari ({tanggal(c.startDate)} s/d {tanggal(c.endDate)})</span>
                    <span className="flex gap-1.5">
                      <form action={putuskanCuti}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="keputusan" value="disetujui" />
                        <button type="submit" className="btn-emerald btn-sm">Setujui</button>
                      </form>
                      <form action={putuskanCuti}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="keputusan" value="ditolak" />
                        <button type="submit" className="btn-danger btn-sm">Tolak</button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>

      {/* ===== Payroll (gated) ===== */}
      {lihatGaji ? (
        <Card className="mb-6">
          <CardHeader
            title="Payroll (PPh 21 TER — format umum)"
            desc="Draft dulu (dapat ditinjau), posting immutable dengan jurnal DR 5-5500 Beban Gaji / CR 2-2500 Utang PPh 21 / CR 1-1000 Kas. Tarif TER per karyawan diisi dari tabel resmi — disclaimer: BUKAN nasihat pajak; konfirmasi peraturan yang berlaku."
          />
          <form action={buatPayroll} className="flex flex-wrap items-end gap-3 px-5 pb-4">
            <div>
              <label className="label" htmlFor="pay-period">Periode (YYYY-MM)</label>
              <input id="pay-period" name="period" className="input !w-36" placeholder={hariIniStr.slice(0, 7)} defaultValue={hariIniStr.slice(0, 7)} required />
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {aktif.slice(0, 8).map((e) => (
                <div key={e.id} className="rounded-lg border border-slate-200 px-3 py-2">
                  <p className="text-[11px] font-bold text-pine-950">{e.employeeNo} {e.fullName}</p>
                  <p className="text-[10px] text-slate-500">pokok {rupiah(e.baseSalaryAmount)} · TER {e.pph21TerBps} bps</p>
                  <div className="mt-1 flex gap-1">
                    <input name={`allow_${e.id}`} type="number" min={0} defaultValue={0} className="input !w-24 !px-2 !py-1 text-[11px]" aria-label={`Tunjangan ${e.fullName}`} />
                    <input name={`ded_${e.id}`} type="number" min={0} defaultValue={0} className="input !w-24 !px-2 !py-1 text-[11px]" aria-label={`Potongan ${e.fullName}`} />
                  </div>
                  <p className="mt-0.5 text-[9px] text-slate-400">tunjangan | potongan</p>
                </div>
              ))}
            </div>
            <button type="submit" className="btn-ghost">Buat draft payroll</button>
          </form>
          <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
            <table className="table-base">
              <thead><tr><th>Periode</th><th>Status</th><th className="text-right">Karyawan</th><th className="text-right">Bruto</th><th className="text-right">PPh 21</th><th className="text-right">Neto</th><th>Jurnal</th><th className="text-right">Aksi</th></tr></thead>
              <tbody>
                {payrollRuns.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs font-bold">{r.period}</td>
                    <td><Badge s={r.status === "posted" ? "selesai" : "draft"} /></td>
                    <td className="text-right text-sm">{r.employeeCount}</td>
                    <td className="text-right text-sm">{rupiah(r.grossTotal)}</td>
                    <td className="text-right text-sm">{rupiah(r.pphTotal)}</td>
                    <td className="text-right text-sm font-bold">{rupiah(r.netTotal)}</td>
                    <td className="font-mono text-xs text-slate-600">{r.journalNumber ?? "—"}</td>
                    <td className="text-right">
                      {r.status === "draft" ? (
                        <form action={postingPayroll}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className="btn-emerald btn-sm">Posting</button>
                        </form>
                      ) : <span className="text-xs text-slate-400">immutable</span>}
                    </td>
                  </tr>
                ))}
                {payrollRuns.length === 0 ? <tr><td colSpan={8} className="text-center text-sm text-slate-500">Belum ada payroll.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* ===== Rekrutmen fairness ===== */}
      <Card className="mb-6">
        <CardHeader
          title="Rekrutmen — skrining deterministik & fair (F022)"
          desc="Skor 0–100 dari atribut pekerjaan SAJA: pengalaman 40 · sertifikasi 30 · bahasa operasional 30 (bobot terbuka). Fairness guard menolak atribut usia/gender/agama/suku — keputusan akhir tetap manusia."
        />
        <form action={tambahKandidat} className="grid gap-3 border-t border-slate-100 px-5 py-5 sm:grid-cols-3 lg:grid-cols-6">
          <input name="name" className="input text-xs" placeholder="Nama kandidat *" required />
          <input name="position" className="input text-xs" placeholder="Posisi dilamar *" required />
          <input name="yearsExperience" type="number" min={0} max={60} className="input text-xs" placeholder="Tahun pengalaman" defaultValue={0} />
          <input name="certifications" className="input text-xs" placeholder="Sertifikasi (koma)" />
          <input name="languageSkill" className="input text-xs" placeholder="Bahasa: ar, en" />
          <button type="submit" className="btn-primary btn-sm">Skrining</button>
        </form>
        <div className="overflow-x-auto scrollbar-thin border-t border-slate-100">
          <table className="table-base">
            <thead><tr><th>Kandidat</th><th>Posisi</th><th>Skor (explainable)</th><th>Status</th><th className="text-right">Keputusan</th></tr></thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id}>
                  <td className="text-sm font-semibold">{c.name}</td>
                  <td className="text-xs text-slate-600">{c.position}</td>
                  <td>
                    {c.screeningScore != null ? (
                      <details>
                        <summary className="cursor-pointer list-none"><span className="rounded-full bg-pine-900 px-2 py-0.5 text-[11px] font-bold text-white">{c.screeningScore}/100</span> <span className="text-[10px] text-slate-400">faktor?</span></summary>
                        <p className="mt-1 max-w-md rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-600">{c.screeningDetail}</p>
                      </details>
                    ) : "—"}
                  </td>
                  <td><Badge s={c.status === "diterima" ? "selesai" : c.status === "ditolak" ? "ditolak" : "terbuka"} /></td>
                  <td>
                    <div className="flex justify-end gap-1.5">
                      <form action={putuskanKandidat}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="keputusan" value="interview" />
                        <button type="submit" className="btn-ghost btn-sm">Interview</button>
                      </form>
                      <form action={putuskanKandidat}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="keputusan" value="diterima" />
                        <button type="submit" className="btn-emerald btn-sm">Terima</button>
                      </form>
                      <form action={putuskanKandidat}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="keputusan" value="ditolak" />
                        <button type="submit" className="btn-danger btn-sm">Tolak</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {candidates.length === 0 ? <tr><td colSpan={5} className="text-center text-sm text-slate-500">Belum ada kandidat.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Catatan desain (ADR-041): HRIS dibangun PRIVACY-FIRST — tanpa GPS wajib (lokasi bebas-teks + consent eksplisit),
        tanpa penyimpanan nomor identitas polos (ter-mask), gaji tampil hanya untuk DIREKTUR/FINANCE. Skor kandidat
        deterministik dengan bobot terbuka dan fairness guard yang diuji di script verifikasi; keputusan tetap manusia.
        Payroll memakai tarif TER yang diisi pengguna dari tabel resmi — sistem TIDAK PERNAH menebak pajak.
      </p>
    </>
  );
}
