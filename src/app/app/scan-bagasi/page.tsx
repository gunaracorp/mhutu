import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, KpiCard, EmptyState, Icon } from "@/components/ui";
import { tanggal } from "@/lib/format";
import ScanClient from "./ScanClient";

export const metadata = { title: "Scanner Bagasi" };
export const dynamic = "force-dynamic";

const LABEL_STATUS: Record<string, string> = {
  dicetak: "Dicetak",
  di_scan_masuk: "Scan masuk",
  dimuat: "Dimuat",
  diserahterima: "Diserahterima",
  hilang: "Hilang",
};

const PESAN_ERR: Record<string, string> = {
  isi: "Payload QR/kode tag kosong atau format asing — periksa kembali.",
  tidak_ditemukan: "Tag bagasi tidak ditemukan pada tenant ini.",
  kustodi: "Loncatan tahap kustodi ditolak — ikuti rantai: dicetak → scan masuk → dimuat → serah terima.",
};

export default async function ScanBagasiPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string; to?: string; from?: string }> }) {
  const user = await requireUser("scan");
  const sp = await searchParams;

  const tags = await db.bagTag.findMany({
    where: { tenantId: user.tenantId },
    include: { departure: { select: { code: true, departureDate: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const scans = await db.bagScan.findMany({
    where: { tag: { tenantId: user.tenantId } },
    include: { tag: { select: { code: true } } },
    orderBy: { scannedAt: "desc" },
    take: 10,
  });
  const perStatus = new Map<string, number>();
  for (const t of tags) perStatus.set(t.status, (perStatus.get(t.status) ?? 0) + 1);

  return (
    <>
      <PageHeader
        title="Scanner Bagasi (Kamera + Senior Mode)"
        desc="Pindai QR tag bagasi langsung dari kamera perangkat (BarcodeDetector) atau input manual sebagai fallback — keduanya terekam identik pada rantai kustodi append-only (ADR-031)."
      />

      {sp.err && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {PESAN_ERR[sp.err] ?? "Pindai gagal."}
          {sp.err === "kustodi" && sp.from ? ` Status tag saat ini: ${LABEL_STATUS[sp.from] ?? sp.from}.` : ""}
        </div>
      )}
      {sp.ok && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          Tag {sp.ok} tercatat → {LABEL_STATUS[sp.to ?? ""] ?? sp.to}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["dicetak", "di_scan_masuk", "dimuat", "diserahterima"].map((s) => (
          <KpiCard
            key={s}
            label={LABEL_STATUS[s]}
            value={perStatus.get(s) ?? 0}
            sub={s === "hilang" ? "dicatat, tidak dihapus" : "tag tenant ini"}
            icon={<Icon name="paket" className="h-5 w-5" />}
            accent={s === "diserahterima" ? "emerald" : s === "dicetak" ? "navy" : "gold"}
          />
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader title="Pindai" desc="Kamera memakai BarcodeDetector (format qr_code). Bila tidak tersedia — mis. browser tanpa API atau konteks tidak aman — input manual tetap berfungsi penuh." />
        <ScanClient />
      </Card>

      <Card className="mt-6">
        <CardHeader title="10 pindaian terakhir" desc="Append-only — riwayat kustodi tidak dapat diubah/dihapus dari UI." />
        {scans.length === 0 ? (
          <EmptyState title="Belum ada pindaian" desc="Cetak tag bagasi di halaman Manifest keberangkatan, lalu pindai di sini." />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="table-base">
              <thead>
                <tr><th>Waktu</th><th>Tag</th><th>Jenis</th><th>Petugas</th><th>Catatan</th></tr>
              </thead>
              <tbody>
                {scans.map((s) => (
                  <tr key={s.id}>
                    <td>{tanggal(s.scannedAt)} {new Date(s.scannedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="font-mono font-semibold">{s.tag.code}</td>
                    <td>{s.kind}</td>
                    <td>{s.actorName}</td>
                    <td>{s.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
