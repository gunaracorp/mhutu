import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tanggalWaktu } from "@/lib/format";
import { tautanAman } from "@/lib/vault";
import { unggahDokumen, ubahStatusVault } from "./actions";

export const metadata = { title: "Brankas Dokumen" };

const DOC_TYPES = [
  { v: "paspor", l: "Paspor" },
  { v: "visa", l: "Visa" },
  { v: "ktp", l: "KTP" },
  { v: "kartu_vaksin", l: "Kartu vaksin" },
  { v: "buku_manasik", l: "Buku manasik" },
  { v: "foto_4x6", l: "Foto 4×6" },
  { v: "kontrak", l: "Kontrak vendor" },
  { v: "izin", l: "Izin / lisensi" },
];

export default async function VaultPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("vault");
  const { err, ok } = await searchParams;

  const [files, pilgrims] = await Promise.all([
    db.vaultFile.findMany({
      where: { tenantId: user.tenantId },
      include: { pilgrim: true },
      orderBy: { id: "desc" },
    }),
    db.pilgrim.findMany({
      where: { tenantId: user.tenantId, recordStatus: "aktif" },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const tersimpan = files.filter((f) => f.status === "tersimpan");
  const diblokir = files.filter((f) => f.status === "diblokir");
  const totalKB = tersimpan.reduce((s, f) => s + f.sizeBytes, 0) / 1024;

  const pesanErr: Record<string, string> = {
    file: "Pilih berkas terlebih dahulu.",
    ukuran: "Ukuran berkas melebihi batas 5 MB (demo).",
    tipe: "Tipe berkas tidak diizinkan. Hanya PDF, PNG, dan JPG — diperiksa dari magic bytes, bukan nama file.",
    jamaah: "Jamaah tidak ditemukan pada tenant aktif.",
    transisi: "Transisi status tidak sah.",
    tidak_ditemukan: "Berkas tidak ditemukan pada tenant aktif.",
  };

  return (
    <>
      <PageHeader
        title="Brankas Dokumen"
        desc="Berkas tersimpan di penyimpanan privat (di luar folder publik). Unduhan hanya melalui tautan bertanda tangan HMAC yang kedaluwarsa dalam 5 menit — bukan URL statis."
        action={
          <a href="#unggah" className="btn-primary btn-sm">+ Unggah berkas</a>
        }
      />

      {ok ? (
        <div className="mb-5">
          <Alert kind={ok === "diblokir" ? "warning" : "success"}>
            {ok === "diblokir"
              ? "Unggahan terdeteksi pola berbahaya oleh scan stub — berkas DIBLOKIR dan tidak disimpan ke penyimpanan."
              : "Berkas berhasil diunggah ke brankas. Sha256 tercatat untuk integritas."}
          </Alert>
        </div>
      ) : null}
      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Berkas tersimpan" value={tersimpan.length} sub="Status aktif" icon={<Icon name="brankas" className="h-5 w-5" />} accent="navy" />
        <KpiCard label="Total ukuran" value={`${totalKB.toFixed(1)} KB`} sub="Penyimpanan privat tenant" icon={<Icon name="paket" className="h-5 w-5" />} accent="emerald" />
        <KpiCard label="Diblokir" value={diblokir.length} sub="Scan/manual — unduh dimatikan" icon={<Icon name="bahaya" className="h-5 w-5" />} accent="rose" />
        <KpiCard label="Kedaluwarsa tautan" value="5 menit" sub="Signed URL HMAC-SHA256" icon={<Icon name="jam" className="h-5 w-5" />} accent="gold" />
      </div>

      {/* Form unggah */}
      <Card className="mt-6">
        <div id="unggah" />
        <CardHeader
          title="Unggah berkas"
          desc="Maks 5 MB · PDF/PNG/JPG · diperiksa magic bytes + stub antivirus. Coba unggah berkas uji EICAR untuk melihat alur pemblokiran."
        />
        <div className="px-5 py-4">
          <form action={unggahDokumen} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="label" htmlFor="v-title">Judul</label>
              <input id="v-title" name="title" placeholder="mis. Paspor Nurhayati (hal. 1)" className="input" />
            </div>
            <div>
              <label className="label" htmlFor="v-doctype">Jenis dokumen</label>
              <select id="v-doctype" name="docType" className="input" defaultValue="kontrak">
                {DOC_TYPES.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="v-pilgrim">Kaitkan ke jamaah (opsional)</label>
              <select id="v-pilgrim" name="pilgrimId" className="input" defaultValue="">
                <option value="">— tidak dikaitkan —</option>
                {pilgrims.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="v-file">Berkas</label>
              <input id="v-file" type="file" name="file" required accept=".pdf,.png,.jpg,.jpeg" className="input file:mr-2 file:rounded-lg file:border-0 file:bg-navy-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white" />
            </div>
            <div className="sm:col-span-2 xl:col-span-4 flex justify-end">
              <button type="submit" className="btn-primary btn-sm">Unggah ke brankas</button>
            </div>
          </form>
        </div>
      </Card>

      {/* Daftar berkas */}
      <Card className="mt-6">
        <CardHeader title="Daftar berkas" desc="Tombol unduh menghasilkan signed URL aktif 5 menit sejak halaman dimuat." />
        {files.length === 0 ? (
          <EmptyState title="Brankas masih kosong" desc="Unggah berkas pertama melalui formulir di atas." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Berkas</th><th>Jenis</th><th>Jamaah</th><th className="text-right">Ukuran</th><th>Sha256</th><th>Status</th><th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id} className={f.status === "diblokir" ? "bg-rose-50/40" : undefined}>
                    <td>
                      <p className="text-sm font-bold text-navy-900">{f.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">{f.fileName} · {tanggalWaktu(f.createdAt)} · oleh {f.uploadedBy}</p>
                    </td>
                    <td className="text-xs">{DOC_TYPES.find((d) => d.v === f.docType)?.l ?? f.docType}</td>
                    <td className="text-xs text-slate-600">{f.pilgrim ? f.pilgrim.fullName : "—"}</td>
                    <td className="text-right text-xs font-semibold">{(f.sizeBytes / 1024).toFixed(1)} KB</td>
                    <td className="font-mono text-[10px] text-slate-400">{f.sha256.slice(0, 10)}…</td>
                    <td>
                      <Badge s={f.status} />
                      {f.scanNote ? <p className="mt-1 max-w-[220px] text-[10px] italic text-slate-500">{f.scanNote}</p> : null}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        {f.status === "tersimpan" && f.storageKey ? (
                          <Link href={tautanAman(f.id)} className="btn-ghost btn-sm" prefetch={false}>Unduh</Link>
                        ) : null}
                        {f.status === "tersimpan" ? (
                          <form action={ubahStatusVault}>
                            <input type="hidden" name="id" value={f.id} />
                            <input type="hidden" name="next" value="diblokir" />
                            <button type="submit" className="btn-danger btn-sm">Blokir</button>
                          </form>
                        ) : (
                          <form action={ubahStatusVault}>
                            <input type="hidden" name="id" value={f.id} />
                            <input type="hidden" name="next" value="tersimpan" />
                            <button type="submit" className="btn-emerald btn-sm">Pulihkan</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: penyimpanan <b>di luar folder publik</b> (tidak bisa diakses URL langsung), verifikasi <b>magic bytes</b>,
        <b> sha256</b> per berkas untuk integritas, <b>signed URL HMAC + kedaluwarsa</b> untuk unduh, dan <b>blokir/pulihkan</b> oleh
        peran berwenang. Produksi: object storage privat + KMS, antivirus nyata, dan audit akses per unduhan.
      </p>
    </>
  );
}
