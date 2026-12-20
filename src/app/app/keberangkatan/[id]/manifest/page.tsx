import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal } from "@/lib/format";
import { label } from "@/lib/state";
import Link from "next/link";
import { generateManifest, cetakBagasi, pindaiBagasi } from "./actions";

export const metadata = { title: "Manifest Keberangkatan" };

const URUTAN_KUSTODI = ["dicetak", "di_scan_masuk", "dimuat", "diserahterima"] as const;

export default async function ManifestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  const user = await requireUser("keberangkatan");
  const { id } = await params;
  const { err } = await searchParams;
  const departureId = Number(id);
  if (!Number.isInteger(departureId)) redirect("/app/keberangkatan");

  const dep = await db.departure.findFirst({
    where: { id: departureId, tenantId: user.tenantId },
    include: { package: true },
  });
  if (!dep) redirect("/app/keberangkatan");

  const [versions, tags] = await Promise.all([
    db.manifestVersion.findMany({
      where: { departureId: dep.id },
      orderBy: { version: "desc" },
    }),
    db.bagTag.findMany({
      where: { departureId: dep.id, tenantId: user.tenantId },
      include: { pilgrim: true, scans: { orderBy: { scannedAt: "asc" } } },
      orderBy: { code: "asc" },
    }),
  ]);

  const qrSvgs = await Promise.all(
    tags.map((t) =>
      QRCode.toString(t.qrPayload, { type: "svg", margin: 0, width: 56, errorCorrectionLevel: "M" })
    )
  );

  const aktif = versions.find((v) => v.status === "aktif");
  const pesanErr: Record<string, string> = {
    kosong: "Tidak ada jamaah aktif untuk dimanifestkan.",
    bagasi_ada: "Semua jamaah manifest sudah memiliki tag bagasi.",
    kustodi: "Transisi kustodi tidak sah menurut rantai wajib: dicetak → scan masuk → dimuat → serah terima.",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
  };

  return (
    <>
      <PageHeader
        title={`Manifest — ${dep.code}`}
        desc={`${dep.package.name} · berangkat ${tanggal(dep.departureDate)}${dep.returnDate ? ` · pulang ${tanggal(dep.returnDate)}` : ""}`}
        action={
          <>
            <Link href="/app/keberangkatan" className="btn-ghost btn-sm">← Keberangkatan</Link>
            <form action={generateManifest}>
              <input type="hidden" name="departureId" value={dep.id} />
              <button type="submit" className="btn-primary btn-sm">Generate manifest berversi</button>
            </form>
          </>
        }
      />

      {err ? <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Permintaan tidak sah."}</Alert></div> : null}

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Manifest berversi F025 */}
        <div className="lg:col-span-3 space-y-5">
          {versions.length === 0 ? (
            <Card>
              <EmptyState
                title="Belum ada manifest"
                desc="Generate manifest untuk membuat snapshot berversi: baris, konflik, dan checksum."
              />
            </Card>
          ) : (
            versions.map((v) => (
              <Card key={v.id} className={aktif?.id === v.id ? "ring-2 ring-emerald-200" : ""}>
                <CardHeader
                  title={`Versi v${v.version} · ${v.pilgrimCount} jamaah`}
                  desc={`Dibuat ${v.generatedAt.toISOString().slice(0, 16).replace("T", " ")} oleh ${v.generatedBy} (${v.generatedRole})`}
                  action={<Badge s={v.status} />}
                />
                <div className="px-5 py-3 text-[11px] font-mono text-slate-500">
                  checksum: {v.checksum.slice(0, 32)}…
                </div>
                {JSON.parse(v.conflictsJson).length > 0 ? (
                  <div className="mx-5 mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                    <p className="text-xs font-bold text-amber-900">Konflik terdeteksi ({JSON.parse(v.conflictsJson).length}) — gate tetap mengikuti hard blocker:</p>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-amber-800">
                      {(JSON.parse(v.conflictsJson) as { code: string; row: number; detail: string }[]).map((c, i) => (
                        <li key={i}>{c.code} · {c.detail}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="mx-5 mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800">Tanpa konflik terdeteksi saat generate.</div>
                )}
                <div className="overflow-x-auto scrollbar-thin">
                  <table className="table-base">
                    <thead>
                      <tr><th>No</th><th>Booking</th><th>Nama</th><th>JK</th><th>Paspor (mask)</th><th>Dok</th></tr>
                    </thead>
                    <tbody>
                      {(JSON.parse(v.payloadJson) as {
                        no: number; bookingCode: string; pilgrimName: string;
                        gender: string | null; passportMasked: string | null;
                        docVerified: number; docTotal: number;
                      }[]).map((r) => (
                        <tr key={r.no}>
                          <td className="text-xs text-slate-400">{r.no}</td>
                          <td className="font-mono text-xs font-bold text-pine-700">{r.bookingCode}</td>
                          <td className="text-sm font-semibold text-pine-950">{r.pilgrimName}</td>
                          <td className="text-xs">{r.gender === "L" ? "Laki-laki" : r.gender === "P" ? "Perempuan" : "—"}</td>
                          <td className="font-mono text-xs">{r.passportMasked ?? "—"}</td>
                          <td className={`text-xs font-bold ${r.docTotal > 0 && r.docVerified < r.docTotal ? "text-amber-700" : "text-emerald-700"}`}>{r.docVerified}/{r.docTotal}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {aktif?.id === v.id ? (
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3">
                    <a href={`/api/export?jenis=manifest&versionId=${v.id}`} className="btn-ghost btn-sm">Ekspor manifest CSV</a>
                    <a href={`/api/export?jenis=manifest_regulator&versionId=${v.id}`} className="btn-ghost btn-sm">Ekspor format regulator (F028)</a>
                  </div>
                ) : null}
              </Card>
            ))
          )}
        </div>

        {/* Bagasi F026 */}
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader
              title="Bagasi QR — chain-of-custody"
              desc="Rantai wajib: dicetak → scan masuk → dimuat → serah terima. Scan tercatat append-only."
              action={
                <form action={cetakBagasi}>
                  <input type="hidden" name="departureId" value={dep.id} />
                  <button type="submit" className="btn-zamrud btn-sm">Cetak tag</button>
                </form>
              }
            />
            {tags.length === 0 ? (
              <EmptyState title="Belum ada tag bagasi" desc="Cetak tag untuk jamaah manifest terbaru." />
            ) : (
              <div className="divide-y divide-slate-100">
                {tags.map((t) => {
                  const idx = URUTAN_KUSTODI.indexOf(t.status as (typeof URUTAN_KUSTODI)[number]);
                  const next = idx >= 0 && idx < URUTAN_KUSTODI.length - 1 ? URUTAN_KUSTODI[idx + 1] : null;
                  return (
                    <div key={t.id} className="flex items-center gap-3 px-5 py-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-slate-200">
                        <div
                          className="h-12 w-12 [&>svg]:h-12 [&>svg]:w-12"
                          dangerouslySetInnerHTML={{ __html: qrSvgs[tags.indexOf(t)] ?? "" }}
                          role="img"
                          aria-label={`QR bagasi ${t.code}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-bold text-pine-900">{t.code}</p>
                        <p className="truncate text-sm font-semibold text-pine-950">{t.pilgrim.fullName}</p>
                        <p className="text-[11px] text-slate-500">{t.scans.length} scan · {label(t.status)}</p>
                        <div className="mt-1 flex gap-1">
                          {URUTAN_KUSTODI.map((s, i) => (
                            <span key={s} className={`h-1.5 w-8 rounded-full ${i <= idx && idx >= 0 ? "bg-emerald-500" : "bg-slate-200"}`} />
                          ))}
                        </div>
                      </div>
                      {next ? (
                        <form action={pindaiBagasi} className="shrink-0">
                          <input type="hidden" name="tagId" value={t.id} />
                          <input type="hidden" name="target" value={next} />
                          <button type="submit" className="btn-emerald btn-sm">Pindai → {label(next)}</button>
                        </form>
                      ) : (
                        <Badge s={t.status} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Kontrol aktif: manifest = SNAPSHOT berversi (versi lama tidak pernah diedit, checksum sha256 kanonik),
        konflik dokumen terdeteksi deterministik saat generate, nomor paspor selalu dalam versi ter-mask pada layar maupun
        ekspor, dan ekspor regulator memakai peta kolom terdokumentasi MHUTU — tanpa meniru berkas resmi mana pun.
        Tag hilang dari status mana pun dicatat sebagai transisi &quot;hilang&quot; (bukan penghapusan).
      </p>
    </>
  );
}
