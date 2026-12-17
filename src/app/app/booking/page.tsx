import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser, canSeeMoney } from "@/lib/auth";
import { Card, CardHeader, PageHeader, Badge, Alert, EmptyState } from "@/components/ui";
import { tanggal, rupiah } from "@/lib/format";
import { label, BOOKING_TRANSITIONS } from "@/lib/state";
import { ajukanInvoice, konfirmasiBooking, batalkanBooking, selesaikanBooking } from "./actions";

export const metadata = { title: "Booking" };

export default async function BookingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  const user = await requireUser("booking");
  const { err, ok } = await searchParams;
  const uang = canSeeMoney(user.role);
  const bolehKelola = ["DIREKTUR", "FINANCE", "SALES", "OPERASIONAL"].includes(user.role);

  const bookings = await db.booking.findMany({
    where: { tenantId: user.tenantId },
    include: {
      departure: { include: { package: true } },
      agent: true,
      pilgrims: { include: { pilgrim: true } },
      invoices: { include: { receipts: true } },
    },
    orderBy: { id: "desc" },
  });

  const pesanErr: Record<string, string> = {
    oversell: "Reservasi ditolak: stok kursi tidak mencukupi (perlindungan oversell aktif).",
    duplikat: "Jamaah sudah terdaftar pada keberangkatan ini — duplikasi diblokir.",
    jamaah: "Pilih minimal satu jamaah.",
    belum_lunas: "Konfirmasi ditolak: invoice belum berstatus lunas.",
    belum_rekonsiliasi: "Konfirmasi ditolak: masih ada bukti pembayaran yang belum terekonsiliasi.",
    ada_pembayaran: "Pembatalan ditolak: booking sudah memiliki bukti pembayaran. Alur refund/reversal dibangun pada Fase 2 agar dana tetap konsisten.",
    transisi: "Transisi status tidak sah menurut state machine.",
    invoice_ada: "Invoice sudah ada untuk booking ini.",
    keberangkatan: "Booking hanya bisa diselesaikan setelah keberangkatan berstatus Selesai (bukti kepulangan).",
    tidak_ditemukan: "Data tidak ditemukan pada tenant aktif.",
    tutup: "Keberangkatan sudah tutup penjualan.",
    cutoff: "Melewati tanggal cutoff penjualan.",
  };

  return (
    <>
      <PageHeader
        title="Booking"
        desc="State machine: draft → menunggu pembayaran → dikonfirmasi → selesai. Kursi direservasi atomik; pembatalan melepas kursi."
        action={<Link href="/app/booking/baru" className="btn-primary btn-sm">+ Booking baru</Link>}
      />

      {ok ? (
        <div className="mb-5"><Alert kind="success">Booking <b>{ok}</b> berhasil dibuat. Kursi telah direservasi.</Alert></div>
      ) : null}
      {err ? (
        <div className="mb-5"><Alert kind="error">{pesanErr[err] ?? "Terjadi kesalahan."}</Alert></div>
      ) : null}

      {bookings.length === 0 ? (
        <Card><EmptyState title="Belum ada booking" desc="Buat booking dari halaman Booking baru." /></Card>
      ) : (
        <div className="space-y-5">
          {bookings.map((b) => {
            const next = BOOKING_TRANSITIONS[b.status] ?? [];
            const invoiceAktif = b.invoices.find((i) => i.status !== "void");
            const totalReconciled = b.invoices.reduce((s, i) => s + i.receipts.filter((r) => r.verificationStatus === "reconciled").reduce((s2, r) => s2 + r.amount, 0), 0);
            return (
              <Card key={b.id}>
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono">{b.code}</span>
                      <Badge s={b.status} />
                      {invoiceAktif ? <Badge s={invoiceAktif.status} /> : null}
                    </span>
                  }
                  desc={`${b.departure.package.name} · keberangkatan ${b.departure.code} (${tanggal(b.departure.departureDate)})${b.agent ? ` · agen: ${b.agent.displayName}` : ""}${b.leadId ? ` · dari lead #${b.leadId}` : ""}`}
                  action={uang ? <span className="text-sm font-extrabold text-navy-900">{rupiah(b.netAmount)}</span> : undefined}
                />
                <div className="grid gap-4 px-5 py-4 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <div className="flex flex-wrap gap-1.5">
                      {b.pilgrims.map((bp) => (
                        <Link key={bp.id} href={`/app/jamaah/${bp.pilgrimId}`} className="rounded-full bg-navy-50 px-2.5 py-1 text-[11px] font-semibold text-navy-700 ring-1 ring-inset ring-navy-100 hover:bg-navy-100">
                          {bp.pilgrim.fullName} · {rupiah(bp.priceAmount)}
                        </Link>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">
                      Dibuat {tanggal(b.createdAt)} oleh {b.createdByUserId ? "" : "—"}{b.createdByUserId ? "" : ""}
                      {b.createdAt ? "" : ""} · snapshot harga: {uang ? rupiah(b.grossAmount) : "—"}{b.discountAmount > 0 && uang ? ` (diskon ${rupiah(b.discountAmount)})` : ""}
                      {uang ? ` · terekonsiliasi: ${rupiah(totalReconciled)}` : ""}
                    </p>
                  </div>
                  {bolehKelola ? (
                    <div className="flex flex-wrap items-start justify-start gap-2 lg:justify-end">
                      {b.status === "draft" ? (
                        <form action={ajukanInvoice}>
                          <input type="hidden" name="bookingId" value={b.id} />
                          <button type="submit" className="btn-primary btn-sm">Terbitkan invoice</button>
                        </form>
                      ) : null}
                      {b.status === "pending_payment" && invoiceAktif?.status === "paid" ? (
                        <form action={konfirmasiBooking}>
                          <input type="hidden" name="bookingId" value={b.id} />
                          <button type="submit" className="btn-emerald btn-sm">Konfirmasi booking</button>
                        </form>
                      ) : null}
                      {b.status === "confirmed" && b.departure.status === "completed" ? (
                        <form action={selesaikanBooking}>
                          <input type="hidden" name="bookingId" value={b.id} />
                          <button type="submit" className="btn-ghost btn-sm">Tandai selesai (pulang)</button>
                        </form>
                      ) : null}
                      {next.includes("cancelled") ? (
                        <form action={batalkanBooking} className="flex items-center gap-1.5">
                          <input type="hidden" name="bookingId" value={b.id} />
                          <input name="alasan" className="input !w-36 !py-1 !text-xs" placeholder="alasan…" aria-label={`Alasan pembatalan ${b.code}`} />
                          <button type="submit" className="btn-danger btn-sm">Batalkan</button>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                {invoiceAktif ? (
                  <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
                    Invoice <span className="font-mono font-bold text-navy-700">{invoiceAktif.number}</span> ·
                    total {uang ? rupiah(invoiceAktif.totalAmount) : "—"} · jatuh tempo {tanggal(invoiceAktif.dueAt)} ·
                    bukti pembayaran: {invoiceAktif.receipts.length > 0 ? invoiceAktif.receipts.map((r) => `${r.number} (${label(r.verificationStatus)})`).join(", ") : "belum ada"}
                    {uang === false ? "" : ""}
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <p className="mt-5 text-xs leading-relaxed text-slate-500">
        Perlindungan yang aktif di halaman ini: <b>anti-oversell</b> (reservasi atomik dengan guard kapasitas),
        <b> duplikasi jamaah</b> per keberangkatan, <b>idempotensi invoice</b> (satu booking satu invoice aktif),
        konfirmasi hanya setelah <b>lunas + terekonsiliasi</b>, dan pembatalan yang melepas kursi secara konsisten.
      </p>
    </>
  );
}
