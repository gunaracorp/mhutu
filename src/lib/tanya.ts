// ===== Batch 4.5 — Ask MHUTU (Tanya Data) — copilot read-only DETERMINISTIK =====
// Sesuai blueprint §J (AI governance) & F047: analitik read-only, role-scoped, tenant-scoped,
// dengan sitasi record dan abstention. Batch 4.5 memakai interpreter aturan (bukan LLM):
// jawaban selalu dapat direproduksi, tidak ada halusinasi, tidak ada data yang keluar sistem.
// Produksi (Phase 23): di belakang AI gateway — redaksi PII, allowlist alat, audit penuh.

import { db } from "@/lib/db";
import { canSeeMoney, type Role } from "@/lib/auth";
import { rupiah } from "@/lib/format";

export type Jawaban = {
  intent: string | null;
  jawaban: string;
  angka: Array<{ label: string; nilai: string }>;
  sitasi: Array<{ label: string; publicId: string; href: string }>;
  batas: string;
  ditolakPeran?: boolean;
};

const TIDAK_YAKIN: Jawaban = {
  intent: null,
  jawaban:
    "Saya belum yakin memahami pertanyaan ini, dan saya tidak menebak. Saya hanya menjawab dari data tenant Anda dengan rumus tetap — tanpa estimasi yang tidak bisa ditelusuri.",
  angka: [],
  sitasi: [],
  batas: "Coba salah satu pertanyaan yang didukung di bawah.",
};

function mulaiHari(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

export async function tanyaData(
  tenantId: number,
  role: Role,
  pertanyaan: string
): Promise<Jawaban> {
  const q = pertanyaan.toLowerCase().trim();
  const today = mulaiHari();

  // --- Gate peran untuk metrik uang (deny by default) ---
  const uang = /piutang|belum\s*lunas|kas\s*masuk|penerimaan|omzet|pendapatan|komisi|tagihan|invoice/.test(q);
  if (uang && !canSeeMoney(role)) {
    return {
      intent: "peran_ditolak",
      jawaban:
        "Pertanyaan ini menyentuh angka keuangan. Peran Anda tidak memiliki akses metrik keuangan — saya menolak dengan aman, bukan menyembunyikan data.",
      angka: [],
      sitasi: [],
      batas: "Minta peran FINANCE/DIREKTUR bila memang tugas Anda membutuhkan akses ini. Percobaan ini dicatat di audit trail.",
      ditolakPeran: true,
    };
  }

  // --- Intent: jamaah ---
  if (/jamaah|pilgrim/.test(q)) {
    const jamaah = await db.pilgrim.findMany({
      where: { tenantId, recordStatus: "aktif" },
      select: { publicId: true, fullName: true },
      take: 5,
    });
    const total = await db.pilgrim.count({ where: { tenantId, recordStatus: "aktif" } });
    return {
      intent: "jamaah",
      jawaban: `Terdapat ${total} jamaah aktif pada tenant ini (record_status = aktif).`,
      angka: [{ label: "Jamaah aktif", nilai: String(total) }],
      sitasi: jamaah.map((j) => ({ label: j.fullName, publicId: j.publicId, href: "/app/jamaah" })),
      batas: "Jumlah dihitung langsung dari tabel jamaah saat pertanyaan dijawab — tanpa cache, tanpa estimasi.",
    };
  }

  // --- Intent: booking menunggu pembayaran ---
  if (/booking|reservasi/.test(q)) {
    const rows = await db.booking.findMany({
      where: { tenantId, status: { in: ["pending_payment", "draft"] } },
      select: { code: true, publicId: true, status: true },
    });
    const perStatus = new Map<string, number>();
    for (const r of rows) perStatus.set(r.status, (perStatus.get(r.status) ?? 0) + 1);
    return {
      intent: "booking",
      jawaban: `${rows.length} booking belum dikonfirmasi (${[...perStatus.entries()].map(([s, n]) => `${n} ${s}`).join(", ") || "tidak ada"}).`,
      angka: [...perStatus.entries()].map(([s, n]) => ({ label: `Booking ${s}`, nilai: String(n) })),
      sitasi: rows.slice(0, 5).map((b) => ({ label: b.code, publicId: b.publicId, href: "/app/booking" })),
      batas: "Status booking bersifat server-authoritative; pelanggan melihat status yang sama via portal.",
    };
  }

  // --- Intent: piutang ---
  if (/piutang|belum\s*lunas|tagihan/.test(q)) {
    const invoices = await db.invoice.findMany({
      where: { tenantId, status: { in: ["issued", "partially_paid", "overdue"] } },
      include: { receipts: { include: { allocations: true } } },
    });
    let terbayar = 0, total = 0;
    for (const inv of invoices) {
      total += inv.totalAmount;
      terbayar += inv.receipts
        .filter((r) => r.verificationStatus !== "reversed")
        .reduce((s, r) => s + r.allocations.reduce((s2, a) => s2 + a.amount, 0), 0);
    }
    return {
      intent: "piutang",
      jawaban: `Piutang belum lunas: ${rupiah(total - terbayar)} dari ${invoices.length} invoice aktif (total tertagih ${rupiah(total)}).`,
      angka: [
        { label: "Invoice aktif", nilai: String(invoices.length) },
        { label: "Total tertagih", nilai: rupiah(total) },
        { label: "Sudah teralokasi", nilai: rupiah(terbayar) },
        { label: "Piutang sisa", nilai: rupiah(total - terbayar) },
      ],
      sitasi: invoices.slice(0, 5).map((i) => ({ label: i.number, publicId: i.publicId, href: "/app/keuangan" })),
      batas: "Sama dengan definisi laporan keuangan (alokasi receipt non-reversed); dapat dibuka dari halaman Keuangan.",
    };
  }

  // --- Intent: kas masuk ---
  if (/kas\s*masuk|penerimaan|terekonsiliasi/.test(q)) {
    const receipts = await db.receipt.findMany({
      where: { tenantId, verificationStatus: "reconciled" },
      select: { number: true, publicId: true, amount: true, receivedAt: true },
    });
    const bulanIni = receipts.filter((r) => r.receivedAt >= new Date(today.getFullYear(), today.getMonth(), 1));
    const sum = (arr: typeof receipts) => arr.reduce((s, r) => s + r.amount, 0);
    return {
      intent: "kas_masuk",
      jawaban: `Kas masuk terekonsiliasi: ${rupiah(sum(receipts))} total; ${rupiah(sum(bulanIni))} pada bulan berjalan.`,
      angka: [
        { label: "Total terekonsiliasi", nilai: rupiah(sum(receipts)) },
        { label: "Bulan berjalan", nilai: rupiah(sum(bulanIni)) },
      ],
      sitasi: receipts.slice(0, 5).map((r) => ({ label: r.number, publicId: r.publicId, href: "/app/keuangan" })),
      batas: "Hanya receipt berstatus reconciled — bukti pending tidak dihitung.",
    };
  }

  // --- Intent: komisi ---
  if (/komisi/.test(q)) {
    const rows = await db.commission.findMany({
      where: { tenantId, status: "accrued" },
      include: { agent: true },
      take: 5,
    });
    const total = await db.commission.aggregate({ where: { tenantId, status: "accrued" }, _sum: { amount: true } });
    return {
      intent: "komisi",
      jawaban: `Komisi akrual (belum dibayar): ${rupiah(total._sum.amount ?? 0)}${rows.length ? ` — contoh: ${rows.map((r) => r.number).join(", ")}` : ""}.`,
      angka: [{ label: "Komisi akrual", nilai: rupiah(total._sum.amount ?? 0) }],
      sitasi: rows.map((r) => ({ label: `${r.number} (${r.agent.displayName})`, publicId: r.publicId, href: "/app/komisi" })),
      batas: "Akrual berbasis alokasi terekonsiliasi; payout memotong PPh 23 sesuai kebijakan agen.",
    };
  }

  // --- Intent: keberangkatan berikutnya ---
  if (/keberangkatan|berangkat|departure|jadwal/.test(q)) {
    const dep = await db.departure.findFirst({
      where: { tenantId, departureDate: { gte: today }, status: { in: ["open", "closed"] } },
      orderBy: { departureDate: "asc" },
      include: { package: true, readiness: true },
    });
    if (!dep) return { ...TIDAK_YAKIN, jawaban: "Tidak ada keberangkatan mendatang pada tenant ini." };
    const hard = dep.readiness.filter((r) => r.isHardBlocker && r.status === "blocked").length;
    return {
      intent: "keberangkatan",
      jawaban: `Keberangkatan berikutnya: ${dep.code} (${dep.package.name}) pada ${dep.departureDate.toISOString().slice(0, 10)}${hard ? ` — PERHATIAN: ${hard} hard gate masih terblokir.` : "."}`,
      angka: [
        { label: "Kapasitas", nilai: `${dep.reserved}/${dep.capacity}` },
        { label: "Hard gate terblokir", nilai: String(hard) },
      ],
      sitasi: [{ label: dep.code, publicId: dep.publicId, href: "/app/keberangkatan" }],
      batas: "Hard gate tidak dapat dilewati skor kesiapan — lihat halaman Keberangkatan.",
    };
  }

  // --- Intent: kasus ---
  if (/kasus|insiden|komplain|keluhan/.test(q)) {
    const kasus = await db.caseFile.findMany({
      where: { tenantId, status: { in: ["terbuka", "ditangani", "eskalasi"] } },
      select: { number: true, publicId: true, title: true, priority: true },
      orderBy: { openedAt: "desc" },
    });
    const kritis = kasus.filter((k) => k.priority === "kritis" || k.priority === "tinggi").length;
    return {
      intent: "kasus",
      jawaban: `${kasus.length} kasus terbuka (${kritis} berprioritas tinggi/kritis).`,
      angka: [{ label: "Kasus terbuka", nilai: String(kasus.length) }, { label: "Prioritas tinggi/kritis", nilai: String(kritis) }],
      sitasi: kasus.slice(0, 5).map((k) => ({ label: `${k.number} — ${k.title}`, publicId: k.publicId, href: "/app/kasus" })),
      batas: "Setiap pembaruan kasus tersambung ke audit trail.",
    };
  }

  // --- Intent: pemasok bermasalah ---
  if (/pemasok|vendor|supplier/.test(q)) {
    const rows = await db.supplierOrder.findMany({
      where: { tenantId, status: "bermasalah" },
      include: { supplier: true },
      take: 5,
    });
    const total = await db.supplierOrder.count({ where: { tenantId, status: "bermasalah" } });
    return {
      intent: "pemasok",
      jawaban: `${total} pesanan pemasok berstatus bermasalah (butuh tindakan operasional).`,
      angka: [{ label: "Pesanan bermasalah", nilai: String(total) }],
      sitasi: rows.map((r) => ({ label: `${r.number} — ${r.supplier.displayName}`, publicId: r.publicId, href: "/app/pemasok" })),
      batas: "Skor SLA pemasok dihitung hanya dari pemenuhan/dispute terdokumentasi.",
    };
  }

  // --- Intent: dokumen ---
  if (/dokumen|paspor|visa/.test(q)) {
    const [belum, verif] = await Promise.all([
      db.documentItem.count({ where: { pilgrim: { tenantId }, status: { in: ["belum_ada", "diajukan"] } } }),
      db.documentItem.count({ where: { pilgrim: { tenantId }, status: "terverifikasi" } }),
    ]);
    return {
      intent: "dokumen",
      jawaban: `${belum} dokumen jamaah belum terverifikasi; ${verif} sudah terverifikasi.`,
      angka: [{ label: "Belum terverifikasi", nilai: String(belum) }, { label: "Terverifikasi", nilai: String(verif) }],
      sitasi: [],
      batas: "Detail per jamaah ada di halaman Jamaah — saya tidak menampilkan data pribadi di sini.",
    };
  }

  // --- Intent: lead ---
  if (/lead|prospek/.test(q)) {
    const rows = await db.lead.findMany({
      where: { tenantId, status: "baru" },
      select: { name: true, publicId: true, createdAt: true },
      orderBy: { createdAt: "asc" },
      take: 5,
    });
    const total = await db.lead.count({ where: { tenantId, status: "baru" } });
    return {
      intent: "lead",
      jawaban: `${total} lead baru belum dihubungi${rows.length ? ` — tertua: ${rows[0].name}` : ""}.`,
      angka: [{ label: "Lead baru", nilai: String(total) }],
      sitasi: rows.map((r) => ({ label: r.name, publicId: r.publicId, href: "/app/leads" })),
      batas: "Pipeline & SLA follow-up ada di modul CRM.",
    };
  }

  return TIDAK_YAKIN;
}
