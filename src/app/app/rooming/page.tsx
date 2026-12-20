import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon, LinkButton } from "@/components/ui";
import { ringkasRooming, KAPASITAS_KAMAR, KAPASITAS_BUS_BAWAAN } from "@/lib/rooming";
import { aksiTambahRoom, aksiTambahBus, aksiHapusRoom, aksiHapusBus, aksiAutoAssign, aksiDuplikasi } from "./actions";
import { tanggal } from "@/lib/format";

export const metadata = { title: "Rooming & Bus" };
export const dynamic = "force-dynamic";

const PESAN_ERR: Record<string, string> = {
  isi: "Formulir belum lengkap — nomor bus/kursi atau kamar wajib diisi.",
  tidak_ditemukan: "Jamaah tidak ditemukan pada keberangkatan ini.",
  batal: "Jamaah berstatus batal — tidak dapat ditugaskan.",
  kamar_penuh: "Kamar ditolak: kapasitas penuh (double 2 / triple 3 / quad 4) — batas keras server.",
  kursi_dipakai: "Kursi ditolak: sudah diambil penumpang lain pada bus yang sama.",
  bus_penuh: "Bus ditolak: seluruh kursi terpakai — batas keras server.",
  // Batch 8 (ADR-035) + fix konsistensi status booking
  sama: "Duplikasi ditolak: keberangkatan sumber dan target tidak boleh sama.",
  kosong: "Duplikasi ditolak: keberangkatan sumber belum punya penugasan kamar.",
  draft: "Ditolak: booking belum final (draft) — selesaikan booking sebelum rooming.",
};

export default async function RoomingPage({ searchParams }: { searchParams: Promise<{ departure?: string; err?: string; ok?: string; tempatkan?: string; lewati?: string; baru?: string; dkamar?: string; dbus?: string; dlewati?: string }> }) {
  const user = await requireUser("rooming");
  const sp = await searchParams;

  const departures = await db.departure.findMany({
    where: { tenantId: user.tenantId, status: { in: ["open", "departed"] } },
    orderBy: { departureDate: "asc" },
  });
  const departureId = Number(sp.departure) || departures[0]?.id;
  const aktif = departures.find((d) => d.id === departureId);
  const ring = aktif ? await ringkasRooming(db, user.tenantId, aktif.id) : null;

  // Daftar jamaah untuk dropdown form (id = bookingPilgrimId)
  const opsi = ring?.baris ?? [];

  return (
    <>
      <PageHeader
        title="Rooming & Penugasan Bus"
        desc="Penempatan jamaah ke kamar hotel dan bus per keberangkatan (ADR-031). Kapasitas adalah batas keras yang divalidasi server — penugasan ke-5 di kamar quad pasti ditolak."
        action={aktif ? <LinkButton href={`/api/export?jenis=rooming&departure=${aktif.id}`} variant="ghost">Ekspor CSV</LinkButton> : undefined}
      />

      {sp.err && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {PESAN_ERR[sp.err] ?? "Terjadi kesalahan penugasan."}
        </div>
      )}
      {sp.ok && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {sp.ok === "kamar"
            ? "Penempatan kamar tersimpan."
            : sp.ok === "bus"
              ? "Penugasan bus tersimpan."
              : sp.ok === "auto"
                ? `Auto-assign selesai: ${sp.tempatkan ?? 0} jamaah ditempatkan, ${sp.baru ?? 0} kamar baru dibuka, ${sp.lewati ?? 0} dilewati (gender belum diisi — tidak ditebak; isi manual).`
                : sp.ok === "duplikasi"
                  ? `Duplikasi selesai: ${sp.dkamar ?? 0} kamar + ${sp.dbus ?? 0} bus tersalin, ${sp.dlewati ?? 0} baris dilewati (detail di audit & laporan).`
                  : "Perubahan tersimpan."}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {departures.map((d) => (
          <Link
            key={d.id}
            href={`/app/rooming?departure=${d.id}`}
            className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${
              d.id === departureId ? "bg-pine-900 text-white" : "bg-white text-pine-800 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {d.code} · {tanggal(d.departureDate)}
          </Link>
        ))}
        {departures.length === 0 && <p className="text-sm text-slate-500">Belum ada keberangkatan berstatus open/departed.</p>}
      </div>

      {!aktif || !ring ? (
        <EmptyState title="Pilih keberangkatan" desc="Rooming dikelola per keberangkatan aktif." />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Jamaah ikut" value={ring.baris.length} sub={aktif.code} icon={<Icon name="jamaah" className="h-5 w-5" />} accent="navy" />
            <KpiCard label="Belum berkamar" value={ring.belumKamar} sub="Perlu penempatan kamar" icon={<Icon name="pengaturan" className="h-5 w-5" />} accent={ring.belumKamar > 0 ? "rose" : "emerald"} />
            <KpiCard label="Belum berbus" value={ring.belumBus} sub="Perlu penugasan bus" icon={<Icon name="kalender" className="h-5 w-5" />} accent={ring.belumBus > 0 ? "rose" : "emerald"} />
            <KpiCard label="Kamar terpakai" value={ring.kamar.length} sub={`Bus aktif: ${ring.bus.length}`} icon={<Icon name="paket" className="h-5 w-5" />} accent="gold" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Penempatan kamar" desc={`Kapasitas keras: double ${KAPASITAS_KAMAR.double} · triple ${KAPASITAS_KAMAR.triple} · quad ${KAPASITAS_KAMAR.quad}`} />
              <form action={aksiTambahRoom} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="departureId" value={aktif.id} />
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Jamaah</span>
                  <select name="bookingPilgrimId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
                    <option value="" disabled>Pilih jamaah…</option>
                    {opsi.map((b) => (
                      <option key={b.bookingPilgrimId} value={b.bookingPilgrimId}>
                        {b.pilgrimName} ({b.bookingCode}){b.roomNo ? ` — kini ${b.roomNo}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Nomor kamar</span>
                  <input name="roomNo" required placeholder="mis. 704" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Jenis</span>
                  <select name="roomType" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="quad">
                    <option value="double">double (2)</option>
                    <option value="triple">triple (3)</option>
                    <option value="quad">quad (4)</option>
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Hotel (opsional)</span>
                  <input name="hotelName" placeholder="mis. Anwar Al Madinah 2" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <button type="submit" className="sm:col-span-2 rounded-xl bg-pine-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-pine-800">
                  Tempatkan / pindahkan kamar
                </button>
              </form>
            </Card>

            <Card>
              <CardHeader title="Penugasan bus & kursi" desc={`Kapasitas bawaan ${KAPASITAS_BUS_BAWAAN} kursi; kursi unik per bus.`} />
              <form action={aksiTambahBus} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="departureId" value={aktif.id} />
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Jamaah</span>
                  <select name="bookingPilgrimId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
                    <option value="" disabled>Pilih jamaah…</option>
                    {opsi.map((b) => (
                      <option key={b.bookingPilgrimId} value={b.bookingPilgrimId}>
                        {b.pilgrimName} ({b.bookingCode}){b.busNo ? ` — kini ${b.busNo}/${b.seatNo}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Bus</span>
                  <input name="busNo" required placeholder="BUS-1" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Kursi</span>
                  <input name="seatNo" type="number" min={1} max={44} required placeholder="1..44" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Plat (opsional)</span>
                  <input name="plateNo" placeholder="B 7011 TRC" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Sopir (opsional)</span>
                  <input name="driverName" placeholder="Nama sopir" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <button type="submit" className="sm:col-span-2 rounded-xl bg-pine-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-pine-800">
                  Tugaskan / pindahkan kursi
                </button>
              </form>
            </Card>
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Auto-assign kamar per gender (ADR-035)" desc="Deterministik: isi kamar existing satu-gender dulu, sisanya buka kamar baru K-01, K-02, … Jamaah tanpa gender TIDAK ditebak — dilewati dan dilaporkan. Kapasitas tetap batas keras."
                action={ring.belumKamar === 0 ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">semua sudah berkamar</span> : undefined} />
              <form action={aksiAutoAssign} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="departureId" value={aktif.id} />
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Jenis kamar baru</span>
                  <select name="roomType" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="quad">
                    <option value="double">double (2)</option>
                    <option value="triple">triple (3)</option>
                    <option value="quad">quad (4)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Awalan nomor kamar</span>
                  <input name="prefix" defaultValue="K-" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Hotel (opsional)</span>
                  <input name="hotelName" placeholder="mis. Anwar Al Madinah 2" className="w-full rounded-xl border-slate-300 text-sm" />
                </label>
                <button type="submit" className="sm:col-span-2 rounded-xl bg-zamrud-500 px-4 py-2.5 text-sm font-bold text-pine-950 hover:bg-zamrud-400">
                  Jalankan auto-assign ({ring.belumKamar} belum berkamar)
                </button>
              </form>
            </Card>

            <Card>
              <CardHeader title="Duplikasi rooming antar keberangkatan (ADR-035)" desc="Salin penugasan kamar (+opsional bus) dari keberangkatan lain untuk jamaah yang sama — usulan awal, bukan override: yang sudah dikamar di target dilewati, konflik kapasitas dilaporkan, hard limit tidak pernah dilewati." />
              <form action={aksiDuplikasi} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="toDepartureId" value={aktif.id} />
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold uppercase text-slate-500">Salin dari keberangkatan</span>
                  <select name="fromDepartureId" required className="w-full rounded-xl border-slate-300 text-sm" defaultValue="">
                    <option value="" disabled>Pilih sumber…</option>
                    {departures.filter((d) => d.id !== aktif.id).map((d) => (
                      <option key={d.id} value={d.id}>{d.code} · {tanggal(d.departureDate)}</option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input name="sertakanBus" type="checkbox" value="1" defaultChecked className="h-4 w-4 rounded border-slate-300" />
                  <span className="text-sm text-slate-600">Sertakan penugasan bus & kursi</span>
                </label>
                <button type="submit" className="sm:col-span-2 rounded-xl bg-pine-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-pine-800">
                  Duplikasi ke {aktif.code}
                </button>
              </form>
            </Card>
          </div>

          {ring.kamar.length > 0 && (
            <Card className="mt-6">
              <CardHeader title="Okupansi kamar" desc="Terisi / kapasitas per nomor kamar." />
              <div className="overflow-x-auto scrollbar-thin">
                <table className="table-base">
                  <thead>
                    <tr><th>Kamar</th><th>Jenis</th><th className="text-right">Terisi</th><th>Keterisian</th></tr>
                  </thead>
                  <tbody>
                    {ring.kamar.map((k) => (
                      <tr key={k.roomNo}>
                        <td className="font-bold">{k.roomNo}</td>
                        <td>{k.roomType}</td>
                        <td className="text-right">{k.terisi}/{k.kapasitas}</td>
                        <td>
                          <div className="h-2 w-40 rounded-full bg-slate-200">
                            <div className={`h-2 rounded-full ${k.terisi >= k.kapasitas ? "bg-emerald-500" : "bg-zamrud-500"}`} style={{ width: `${Math.min(100, (k.terisi / Math.max(k.kapasitas, 1)) * 100)}%` }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {ring.bus.length > 0 && (
            <Card className="mt-6">
              <CardHeader title="Muatan bus" desc="Kursi terpakai per bus." />
              <div className="overflow-x-auto scrollbar-thin">
                <table className="table-base">
                  <thead>
                    <tr><th>Bus</th><th>Plat</th><th className="text-right">Terisi</th><th className="text-right">Kapasitas</th></tr>
                  </thead>
                  <tbody>
                    {ring.bus.map((b) => (
                      <tr key={b.busNo}>
                        <td className="font-bold">{b.busNo}</td>
                        <td>{b.plateNo ?? "—"}</td>
                        <td className="text-right">{b.terisi}</td>
                        <td className="text-right">{b.capacity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card className="mt-6">
            <CardHeader title={`Daftar jamaah — ${aktif.code}`} desc="Kolom kamar/bus dengan tombol lepas. Penugasan ulang di form atas berarti pemindahan." />
            <div className="overflow-x-auto scrollbar-thin">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Booking</th><th>Jamaah</th><th>Tipe</th><th>Kamar</th><th>Bus / kursi</th><th className="text-right">Aksi lepas</th>
                  </tr>
                </thead>
                <tbody>
                  {ring.baris.map((b) => (
                    <tr key={b.bookingPilgrimId}>
                      <td className="font-semibold">{b.bookingCode}</td>
                      <td>{b.pilgrimName}</td>
                      <td>{b.passengerType}</td>
                      <td>{b.roomNo ? `${b.roomNo} (${b.roomType})` : <span className="text-rose-600 font-semibold">belum</span>}</td>
                      <td>{b.busNo ? `${b.busNo} / ${b.seatNo}` : <span className="text-rose-600 font-semibold">belum</span>}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          {b.roomNo && (
                            <form action={aksiHapusRoom}>
                              <input type="hidden" name="departureId" value={aktif.id} />
                              <input type="hidden" name="bookingPilgrimId" value={b.bookingPilgrimId} />
                              <button type="submit" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">Lepas kamar</button>
                            </form>
                          )}
                          {b.busNo && (
                            <form action={aksiHapusBus}>
                              <input type="hidden" name="departureId" value={aktif.id} />
                              <input type="hidden" name="bookingPilgrimId" value={b.bookingPilgrimId} />
                              <button type="submit" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">Lepas bus</button>
                            </form>
                          )}
                          {!b.roomNo && !b.busNo && <span className="text-xs text-slate-400">—</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
