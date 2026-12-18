import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { portalUpload } from "../actions";
import { getPortalBooking } from "@/lib/portal";
import { Card, CardHeader, Badge, Alert, Icon, ProgressBar } from "@/components/ui";
import { tanggal, rupiah, hariLagi } from "@/lib/format";
import { label } from "@/lib/state";
import { portalLogout } from "../actions";

export const metadata = { title: "Dashboard Jamaah" };

const DOC_LABEL: Record<string, string> = {
  paspor: "Paspor",
  foto_4x6: "Foto 4×6",
  ktp: "KTP",
  kartu_vaksin: "Kartu vaksin",
  buku_manasik: "Buku manasik",
  visa: "Visa",
};

const PROGRAM = [
  { t: "Pendaftaran & kontrak", d: "Verifikasi data, pilih paket, tanda tangan perjanjian." },
  { t: "Pembayaran & konfirmasi", d: "Cicilan sesuai jadwal; booking dikonfirmasi setelah lunas + terekonsiliasi." },
  { t: "Manasik & briefing", d: "Pembekalan manasik dan briefing keberangkatan wajib diikuti." },
  { t: "Dokumen & visa", d: "Paspor, visa, kartu vaksin diverifikasi tim operasional." },
  { t: "Keberangkatan", d: "Handling bandara, pendamping kelompok, hotel Makkah & Madinah." },
];

export default async function PortalDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const { err, ok } = await searchParams;
  const booking = await getPortalBooking();
  if (!booking) redirect("/portal?err=sesi");

  const jamaahUtama = booking.pilgrims[0]?.pilgrim;
  const invoiceAktif = booking.invoices.filter((i) => i.status !== "void" && i.status !== "draft");
  const totalTagihan = invoiceAktif.reduce((s, i) => s + i.totalAmount, 0);
  const terbayar = invoiceAktif.reduce((s, i) =>
    s + i.receipts.filter((r) => r.verificationStatus !== "reversed").reduce((s2, r) => s2 + r.allocations.reduce((s3, a) => s3 + a.amount, 0), 0)
  , 0);
  const sisa = totalTagihan - terbayar;
  const persenBayar = totalTagihan ? Math.min(100, Math.round((terbayar / totalTagihan) * 100)) : 0;

  const hMin = hariLagi(booking.departure.departureDate);

  // Kelengkapan dokumen seluruh jamaah pada booking
  const docStats = booking.pilgrims.map((bp) => {
    const docs = bp.pilgrim.documents;
    const verified = docs.filter((d) => d.status === "terverifikasi").length;
    return { pilgrim: bp.pilgrim, docs, verified, total: docs.length };
  });
  const totalDocs = docStats.reduce((s, d) => s + d.total, 0);
  const verDocs = docStats.reduce((s, d) => s + d.verified, 0);

  const receipts = booking.invoices.flatMap((i) => i.receipts).filter((r) => r.verificationStatus !== "reversed");

  return (
    <div className="space-y-6">
      {/* Sambutan */}
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Assalamu&apos;alaikum</p>
          <h1 className="mt-0.5 text-lg font-bold tracking-tight text-navy-950">{jamaahUtama?.fullName ?? booking.code}</h1>
          <p className="mt-1 text-xs text-slate-500">
            Booking <span className="font-mono font-bold text-navy-700">{booking.code}</span> · {booking.departure.package.name} · Keberangkatan {tanggal(booking.departure.departureDate)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-navy-950 px-4 py-2.5 text-center text-white">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-200">{hMin != null && hMin >= 0 ? "Menuju keberangkatan" : "Status"}</p>
            <p className="text-xl font-extrabold text-gold-400">{hMin != null && hMin >= 0 ? `H-${hMin}` : label(booking.status)}</p>
          </div>
          <form action={portalLogout}>
            <button type="submit" className="btn-ghost btn-sm">Keluar</button>
          </form>
        </div>
      </div>

      {/* Status ringkas */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status booking</p>
          <p className="mt-2"><Badge s={booking.status} /></p>
          <p className="mt-2 text-[11px] text-slate-500">{booking.status === "confirmed" ? "Kursi Anda terkunci — lunas & terekonsiliasi." : "Selesaikan pembayaran agar kursi dikonfirmasi."}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Progress pembayaran</p>
          <p className="mt-1 text-xl font-extrabold text-navy-950">{persenBayar}%</p>
          <div className="mt-2"><ProgressBar value={terbayar} max={Math.max(totalTagihan, 1)} /></div>
          <p className="mt-2 text-[11px] text-slate-500">{rupiah(terbayar)} terbayar {sisa > 0 ? `· sisa ${rupiah(sisa)}` : "· LUNAS"}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Dokumen terverifikasi</p>
          <p className="mt-1 text-xl font-extrabold text-navy-950">{verDocs}/{totalDocs}</p>
          <div className="mt-2"><ProgressBar value={verDocs} max={Math.max(totalDocs, 1)} tone="bg-gold-500" /></div>
          <p className="mt-2 text-[11px] text-slate-500">Seluruh jamaah pada booking ini.</p>
        </Card>
      </div>

      {/* Rincian pembayaran */}
      <Card>
        <CardHeader title="Rincian pembayaran" desc="Hanya penerimaan yang TERVERIFIKASI finance yang tampil — bukti manual/klaim tidak dihitung." />
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table-base">
            <thead>
              <tr>
                <th>Bukti</th><th>Tanggal</th><th className="text-right">Nominal</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {receipts.length === 0 ? (
                <tr><td colSpan={4} className="py-6 text-center text-xs text-slate-400">Belum ada pembayaran tercatat.</td></tr>
              ) : (
                receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs font-bold text-navy-900">{r.number}</td>
                    <td className="text-xs text-slate-600">{tanggal(r.receivedAt)}</td>
                    <td className="text-right text-xs font-bold">{rupiah(r.allocations.reduce((s, a) => s + a.amount, 0) || r.amount)}</td>
                    <td><Badge s={r.verificationStatus} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
          Instruksi pembayaran hanya via rekening resmi penyelenggara. Sistem MHUTU mencatat bukti — bukan penampung dana.
        </div>
      </Card>

      {/* Checklist dokumen per jamaah */}
      <Card>
        <CardHeader title="Checklist dokumen jamaah" desc="Perbaruan oleh tim operasional — hubungi pendamping bila ada dokumen ditolak/belum ada." />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          {docStats.map((d) => (
            <div key={d.pilgrim.id} className="rounded-xl border border-slate-100 p-4">
              <p className="text-sm font-bold text-navy-950">{d.pilgrim.fullName}</p>
              {d.pilgrim.passportMasked ? <p className="text-[11px] text-slate-400">Paspor {d.pilgrim.passportMasked} · s.d. {tanggal(d.pilgrim.passportExpiry)}</p> : <p className="text-[11px] text-amber-600">Nomor paspor belum dicatat</p>}
              <div className="mt-2 space-y-1.5">
                {d.docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">{DOC_LABEL[doc.docType] ?? doc.docType}</span>
                    <Badge s={doc.status} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Info keberangkatan & program */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Info keberangkatan" desc="Detail dapat berubah — pantau notifikasi dari pendamping." />
          <div className="grid grid-cols-2 gap-4 px-5 py-4 text-xs">
            <div><p className="text-slate-400">Paket</p><p className="font-bold text-navy-900">{booking.departure.package.name}</p></div>
            <div><p className="text-slate-400">Durasi</p><p className="font-bold text-navy-900">{booking.departure.package.durationDays} hari</p></div>
            <div><p className="text-slate-400">Berangkat</p><p className="font-bold text-navy-900">{tanggal(booking.departure.departureDate)}</p></div>
            <div><p className="text-slate-400">Kembali (rencana)</p><p className="font-bold text-navy-900">{tanggal(booking.departure.returnDate)}</p></div>
            <div><p className="text-slate-400">Jumlah jamaah booking</p><p className="font-bold text-navy-900">{booking.pilgrims.length} orang</p></div>
            <div><p className="text-slate-400">Kode batch</p><p className="font-mono font-bold text-navy-900">{booking.departure.code}</p></div>
          </div>
          {booking.departure.status !== "open" ? (
            <div className="px-5 pb-4"><Alert kind="info">Batch keberangkatan berstatus {label(booking.departure.status)} — informasi lanjut akan diumumkan pendamping.</Alert></div>
          ) : null}
        </Card>
        <Card>
          <CardHeader title="Tahapan program" desc="Alur baku penyelenggaraan — posisi Anda terlihat dari status booking & dokumen." />
          <ol className="space-y-3 px-5 py-4">
            {PROGRAM.map((p, i) => (
              <li key={p.t} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-950 text-[11px] font-bold text-gold-400">{i + 1}</span>
                <div>
                  <p className="text-sm font-bold text-navy-950">{p.t}</p>
                  <p className="text-xs text-slate-500">{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {/* Batch 5 — F042 upload dokumen self-service */}
      <Card className="mt-6">
        <CardHeader
          title="Unggah dokumen Anda (self-service)"
          desc="PDF/JPG/PNG maksimal 5 MB. Berkas masuk brankas privat terenkripsi kontainernya di produksi; staf memverifikasi sebelum checklist Anda naik ke terverifikasi."
        />
        {err === "upload_isi" ? <div className="mx-5 mt-3"><Alert kind="error">Pilih berkas terlebih dahulu.</Alert></div> : null}
        {err === "upload_besar" ? <div className="mx-5 mt-3"><Alert kind="error">Berkas melebihi 5 MB.</Alert></div> : null}
        {err === "upload_tipe" ? <div className="mx-5 mt-3"><Alert kind="error">Tipe berkas tidak dikenali — hanya PDF/JPG/PNG.</Alert></div> : null}
        {err === "upload_virus" ? <div className="mx-5 mt-3"><Alert kind="error">Berkas gagal pemindaian keamanan.</Alert></div> : null}
        {ok === "upload" ? <div className="mx-5 mt-3"><Alert kind="success">Dokumen terkirim — terima kasih. Status verifikasi akan diperbarui oleh staf.</Alert></div> : null}
        <form action={portalUpload} className="grid gap-3 px-5 py-4 sm:grid-cols-3">
          <select name="docType" className="input">
            <option value="paspor">Paspor</option>
            <option value="foto_4x6">Foto 4x6</option>
            <option value="ktp">KTP</option>
            <option value="kartu_vaksin">Kartu vaksin</option>
            <option value="buku_manasik">Buku manasik</option>
          </select>
          <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" className="input sm:col-span-1" required />
          <button type="submit" className="btn-primary btn-sm sm:col-span-1">Unggah ke brankas</button>
        </form>
      </Card>

      <p className="text-center text-[11px] text-slate-400">
        Login portal tercatat pada audit trail penyelenggara (PORTAL_LOGIN) · demo MHUTU — data sintetis
      </p>
    </div>
  );
}
