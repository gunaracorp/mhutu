import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, Icon } from "@/components/ui";
import { tanggal, hariLagi, rupiah } from "@/lib/format";
import { label } from "@/lib/state";
import { ubahDokumen, ajukanDokumen } from "../actions";


const DOK_LIST = ["paspor", "foto_4x6", "ktp", "kartu_vaksin", "buku_manasik", "visa"];
const DOK_LABEL: Record<string, string> = {
  paspor: "Paspor",
  foto_4x6: "Foto 4×6",
  ktp: "KTP",
  kartu_vaksin: "Kartu Vaksin (Menigitis)",
  buku_manasik: "Buku Manasik",
  visa: "Visa (Simulasi)",
};

export default async function JamaahDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser("jamaah");
  const pilgrimId = Number(id);
  if (!Number.isInteger(pilgrimId)) notFound();

  const p = await db.pilgrim.findUnique({
    where: { id: pilgrimId },
    include: {
      documents: { orderBy: { docType: "asc" } },
      consents: { orderBy: { capturedAt: "desc" } },
      bookingPilgrims: {
        include: { booking: { include: { departure: { include: { package: true } } } } },
        orderBy: { id: "desc" },
      },
    },
  });
  if (!p || p.tenantId !== user.tenantId) notFound();

  const bolehVerifikasi = ["DIREKTUR", "OPERASIONAL", "KEPATUHAN"].includes(user.role);
  const pasporHari = p.passportExpiry ? hariLagi(p.passportExpiry) : null;
  const verified = p.documents.filter((d) => DOK_LIST.includes(d.docType) && d.status === "terverifikasi").length;

  return (
    <>
      <Link href="/app/jamaah" className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-navy-600 hover:underline">
        ← Kembali ke daftar jamaah
      </Link>

      <PageHeader title={p.fullName} desc={`Profil jamaah #${p.id} · ${user.tenantName}`} />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Kolom kiri: identitas + booking */}
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Identitas" desc="Prinsip minimalisasi data: demo hanya menyimpan versi ter-mask. Produksi menyimpan ciphertext + HMAC fingerprint." />
            <dl className="grid gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-2">
              <div><dt className="text-[11px] font-bold uppercase text-slate-400">Nama panggilan</dt><dd className="text-sm font-semibold text-navy-950">{p.preferredName ?? "—"}</dd></div>
              <div><dt className="text-[11px] font-bold uppercase text-slate-400">Jenis kelamin</dt><dd className="text-sm font-semibold text-navy-950">{p.gender === "L" ? "Laki-laki" : p.gender === "P" ? "Perempuan" : "—"}</dd></div>
              <div><dt className="text-[11px] font-bold uppercase text-slate-400">Telepon</dt><dd className="text-sm font-semibold text-navy-950">{p.phone ?? "—"}</dd></div>
              <div><dt className="text-[11px] font-bold uppercase text-slate-400">Email</dt><dd className="text-sm font-semibold text-navy-950">{p.email ?? "—"}</dd></div>
              <div>
                <dt className="text-[11px] font-bold uppercase text-slate-400">Paspor (ter-mask)</dt>
                <dd className="text-sm font-semibold text-navy-950">
                  <span className="font-mono">{p.passportMasked ?? "belum dicatat"}</span>
                  {p.passportExpiry ? (
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${pasporHari !== null && pasporHari < 240 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                      berlaku s.d. {tanggal(p.passportExpiry)}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div><dt className="text-[11px] font-bold uppercase text-slate-400">Kontak darurat</dt><dd className="text-sm font-semibold text-navy-950">{p.emergencyContact ?? "—"}</dd></div>
            </dl>
          </Card>

          {/* Booking jamaah */}
          <Card>
            <CardHeader title="Riwayat booking" desc="Semua booking yang mencantumkan jamaah ini." />
            {p.bookingPilgrims.length === 0 ? (
              <p className="px-5 py-6 text-center text-xs text-slate-500">Belum terdaftar pada booking mana pun.</p>
            ) : (
              <div className="overflow-x-auto scrollbar-thin">
                <table className="table-base">
                  <thead>
                    <tr><th>Kode</th><th>Paket</th><th>Keberangkatan</th><th>Tipe</th><th>Harga</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {p.bookingPilgrims.map((bp) => (
                      <tr key={bp.id}>
                        <td><Link href="/app/booking" className="font-mono text-xs font-bold text-navy-700 hover:underline">{bp.booking.code}</Link></td>
                        <td className="text-xs">{bp.booking.departure.package.name}</td>
                        <td className="text-xs">{tanggal(bp.booking.departure.departureDate)} · <span className="font-mono text-[11px]">{bp.booking.departure.code}</span></td>
                        <td><Badge s={bp.passengerType} /></td>
                        <td className="text-xs font-semibold">{rupiah(bp.priceAmount)}</td>
                        <td className="space-y-1"><Badge s={bp.status} /><Badge s={bp.booking.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Kolom kanan: dokumen + consent */}
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Checklist dokumen"
              desc={`${verified}/${DOK_LIST.length} terverifikasi`}
            />
            <div className="divide-y divide-slate-100">
              {DOK_LIST.map((tipe) => {
                const doc = p.documents.find((d) => d.docType === tipe);
                const status = doc?.status ?? "belum_ada";
                return (
                  <div key={tipe} className="flex items-center justify-between gap-2 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-navy-950">{DOK_LABEL[tipe]}</p>
                      {doc?.expiryDate ? <p className="text-[11px] text-slate-500">kedaluwarsa {tanggal(doc.expiryDate)}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge s={status} />
                      {!bolehVerifikasi ? null : (
                        <>
                          {status === "diajukan" && doc ? (
                            <form action={ubahDokumen}>
                              <input type="hidden" name="docId" value={doc.id} />
                              <input type="hidden" name="next" value="terverifikasi" />
                              <button type="submit" className="btn-emerald btn-sm" title="Verifikasi"><Icon name="cek" className="h-4 w-4" /></button>
                            </form>
                          ) : null}
                          {["diajukan", "terverifikasi"].includes(status) && doc ? (
                            <form action={ubahDokumen}>
                              <input type="hidden" name="docId" value={doc.id} />
                              <input type="hidden" name="next" value={status === "terverifikasi" ? "diajukan" : "ditolak"} />
                              <button type="submit" className="btn-danger btn-sm" title={status === "terverifikasi" ? "Batal verifikasi" : "Tolak"}>
                                ✕
                              </button>
                            </form>
                          ) : null}
                          {status === "belum_ada" ? (
                            <form action={ajukanDokumen}>
                              <input type="hidden" name="pilgrimId" value={p.id} />
                              <input type="hidden" name="docType" value={tipe} />
                              <button type="submit" className="btn-ghost btn-sm">Ajukan</button>
                            </form>
                          ) : null}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {!bolehVerifikasi ? (
              <p className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
                Peran Anda hanya dapat melihat status dokumen — verifikasi memerlukan peran Operasional/Kepatuhan/Direktur.
              </p>
            ) : null}
          </Card>

          <Card>
            <CardHeader title="Consent (persetujuan)" desc="Tujuan, versi kebijakan, kanal, dan status — dasar pemrosesan data pribadi (UU PDP)." />
            <div className="divide-y divide-slate-100">
              {p.consents.length === 0 ? (
                <p className="px-5 py-6 text-center text-xs text-slate-500">Belum ada consent tercatat.</p>
              ) : (
                p.consents.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-5 py-3">
                    <div>
                      <p className="text-sm font-bold text-navy-950">{c.purposeCode}</p>
                      <p className="text-[11px] text-slate-500">
                        {c.policyVersion} · {tanggal(c.capturedAt)} · via {c.channel}
                      </p>
                    </div>
                    <Badge s={c.status} />
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
