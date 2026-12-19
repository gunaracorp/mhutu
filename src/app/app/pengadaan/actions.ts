"use server";

// Batch 9 (ADR-039) — Pengadaan closed-loop:
// PO bergaris → GR (penerimaan, movemen stok otomatis utk item gudang)
// → faktur pemasok bergaris → three-way match (PO × GR × faktur, toleransi 0)
// → faktur ter-match menimbulkan utang: DR 1-1500 Persediaan (baris item)
//    atau DR 5-5100 Beban Operasional (jasa) / CR 2-2100 Utang Pemasok.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { postJournal } from "@/lib/journal";
import { terapkanMovement } from "@/lib/inventaris";
import { threeWayMatch, type MatchInputLine } from "@/lib/erp9";

async function nomorBerikut(tenantId: number, prefix: string): Promise<string> {
  const tahun = new Date().getFullYear();
  const map: Record<string, (n: { number: string }) => boolean> = {
    "GR": (r) => r.number.startsWith(`GR-${tahun}-`),
    "INV-SUP": (r) => r.number.startsWith(`INV-SUP-${tahun}-`),
  };
  if (prefix === "GR") {
    const rows = await db.goodsReceipt.findMany({ where: { tenantId }, select: { number: true } });
    const max = Math.max(0, ...rows.filter(map.GR).map((r) => parseInt(r.number.split("-").pop() ?? "0", 10) || 0));
    return `GR-${tahun}-${String(max + 1).padStart(4, "0")}`;
  }
  const rows = await db.supplierInvoice.findMany({ where: { tenantId }, select: { number: true } });
  const max = Math.max(0, ...rows.filter(map["INV-SUP"]).map((r) => parseInt(r.number.split("-").pop() ?? "0", 10) || 0));
  return `INV-SUP-${tahun}-${String(max + 1).padStart(4, "0")}`;
}

// ===== Tambah baris ke PO (PO harus belum terpenuhi/dibatalkan) =====
export async function tambahBarisPo(formData: FormData) {
  const user = await requireUser("pengadaan");
  const orderId = Number(formData.get("orderId"));
  const description = String(formData.get("description") ?? "").trim();
  const qty = Math.round(Number(formData.get("qty") ?? 0) || 0);
  const unitPriceAmount = Math.round(Number(formData.get("unitPriceAmount") ?? 0) || 0);
  const inventoryItemId = Number(formData.get("inventoryItemId") ?? 0);
  if (!Number.isInteger(orderId) || !description || qty <= 0 || unitPriceAmount < 0) {
    redirect("/app/pengadaan?err=isi");
  }

  const po = await db.supplierOrder.findFirst({ where: { id: orderId, tenantId: user.tenantId } });
  if (!po) redirect("/app/pengadaan?err=tidak_ditemukan");
  if (["dibatalkan"].includes(po.status)) redirect("/app/pengadaan?err=status_final");
  if (inventoryItemId) {
    const item = await db.inventoryItem.findFirst({ where: { id: inventoryItemId, tenantId: user.tenantId } });
    if (!item) redirect("/app/pengadaan?err=tidak_ditemukan");
  }

  await db.$transaction(async (tx) => {
    await tx.supplierOrderLine.create({
      data: { orderId, description, qty, unitPriceAmount, inventoryItemId: inventoryItemId || null },
    });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "PO_LINE_ADDED", subjectType: "SupplierOrder", subjectId: po.number,
      summary: `Baris PO ${po.number}: ${description} × ${qty} @ ${unitPriceAmount}${inventoryItemId ? " (item gudang)" : ""}`,
    });
  });
  revalidatePath("/app/pengadaan");
  redirect("/app/pengadaan");
}

// ===== Posting GR: penerimaan vs baris PO + movemen stok utk item =====
export async function postingGr(formData: FormData) {
  const user = await requireUser("pengadaan");
  const orderId = Number(formData.get("orderId"));
  const receivedAt = String(formData.get("receivedAt") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;
  // Baris GR dari form: qty_<orderLineId> (0 = tidak diterima baris ini)
  if (!Number.isInteger(orderId) || !receivedAt) redirect("/app/pengadaan?err=isi");

  const po = await db.supplierOrder.findFirst({
    where: { id: orderId, tenantId: user.tenantId },
    include: { lines: true },
  });
  if (!po) redirect("/app/pengadaan?err=tidak_ditemukan");
  if (["dibatalkan"].includes(po.status)) redirect("/app/pengadaan?err=status_final");

  const nomor = await nomorBerikut(user.tenantId, "GR");
  const hasil = await db.$transaction(async (tx) => {
    const barisDipakai: { orderLineId: number; qtyReceived: number }[] = [];
    for (const line of po.lines) {
      const qty = Math.max(0, Math.round(Number(formData.get(`qty_${line.id}`) ?? 0) || 0));
      if (qty > 0) barisDipakai.push({ orderLineId: line.id, qtyReceived: qty });
    }
    if (barisDipakai.length === 0) return { ok: false as const, reason: "tanpa_baris" };

    // Guard: penerimaan kumulatif tidak melebihi qty dipesan (hard limit server).
    for (const b of barisDipakai) {
      const line = po.lines.find((l) => l.id === b.orderLineId)!;
      const sudah = await tx.goodsReceiptLine.aggregate({
        where: { orderLineId: b.orderLineId, goodsReceipt: { status: "posted", tenantId: user.tenantId } },
        _sum: { qtyReceived: true },
      });
      const totalSudah = sudah._sum.qtyReceived ?? 0;
      if (totalSudah + b.qtyReceived > line.qty) return { ok: false as const, reason: "lebih_dari_po" };
    }

    const gr = await tx.goodsReceipt.create({
      data: {
        tenantId: user.tenantId, supplierOrderId: po.id, number: nomor,
        receivedAt: new Date(receivedAt), status: "posted", note, createdByName: user.name,
        lines: { create: barisDipakai.map((b) => ({ orderLineId: b.orderLineId, qtyReceived: b.qtyReceived })) },
      },
    });

    // Movemen stok otomatis utk baris yang terhubung item gudang (PEMBELIAN append-only).
    const movemen: string[] = [];
    for (const b of barisDipakai) {
      const line = po.lines.find((l) => l.id === b.orderLineId)!;
      if (line.inventoryItemId) {
        const r = await terapkanMovement(tx, {
          tenantId: user.tenantId, itemId: line.inventoryItemId, kind: "PEMBELIAN",
          qty: b.qtyReceived, refType: "GoodsReceipt", refId: nomor,
          note: `GR ${nomor} — ${line.description}`, actorName: user.name,
        });
        if (!r.ok) return { ok: false as const, reason: r.reason ?? "movemen_gagal" };
        movemen.push(`${line.description}: +${b.qtyReceived} → ${r.balanceAfter}`);
      }
    }

    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "GR_POSTED", subjectType: "GoodsReceipt", subjectId: gr.publicId,
      summary: `GR ${nomor} posting utk PO ${po.number}: ${barisDipakai.length} baris${movemen.length ? `, movemen stok ${movemen.join("; ")}` : ""}`,
      meta: { nomor, po: po.number, baris: barisDipakai, movemen },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "GoodsReceipt", aggregateId: nomor,
      eventType: "GR_POSTED", payload: { nomor, po: po.number, baris: barisDipakai },
    });
    return { ok: true as const, nomor };
  });

  if (!hasil.ok) redirect(`/app/pengadaan?err=${hasil.reason}`);
  revalidatePath("/app/pengadaan");
  redirect(`/app/pengadaan?ok=${encodeURIComponent(hasil.nomor)}`);
}

// ===== Faktur pemasok bergaris + three-way match + jurnal utang =====
export async function daftarFakturPemasok(formData: FormData) {
  const user = await requireUser("pengadaan");
  const supplierId = Number(formData.get("supplierId"));
  const orderIdRaw = Number(formData.get("orderId") ?? 0);
  const number = String(formData.get("number") ?? "").trim().toUpperCase();
  const invoiceDate = String(formData.get("invoiceDate") ?? "").trim();
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  const currency = String(formData.get("currency") ?? "IDR");
  const rateToIdr = Math.round(Number(formData.get("rateToIdr") ?? 1) || 1);

  interface BarisForm {
    orderLineId?: number;
    description: string;
    qty: number;
    unitPrice: number;
  }
  const baris: BarisForm[] = [];
  for (let i = 0; i < 6; i++) {
    const desc = String(formData.get(`bdesc_${i}`) ?? "").trim();
    const qty = Math.round(Number(formData.get(`bqty_${i}`) ?? 0) || 0);
    const price = Math.round(Number(formData.get(`bprice_${i}`) ?? 0) || 0);
    const olRaw = Number(formData.get(`bline_${i}`) ?? 0);
    if (desc && qty > 0 && price >= 0) {
      baris.push({ orderLineId: Number.isInteger(olRaw) && olRaw > 0 ? olRaw : undefined, description: desc, qty, unitPrice: price });
    }
  }
  if (!Number.isInteger(supplierId) || !number || !invoiceDate || baris.length === 0) redirect("/app/pengadaan?err=isi");

  const supplier = await db.supplier.findFirst({ where: { id: supplierId, tenantId: user.tenantId } });
  if (!supplier) redirect("/app/pengadaan?err=tidak_ditemukan");

  const orderId = Number.isInteger(orderIdRaw) && orderIdRaw > 0 ? orderIdRaw : null;
  const po = orderId
    ? await db.supplierOrder.findFirst({ where: { id: orderId, tenantId: user.tenantId }, include: { lines: true } })
    : null;
  if (orderId && !po) redirect("/app/pengadaan?err=tidak_ditemukan");

  // Kurs: faktur valas dikonversi memakai kurs lock PO bila ada; bila tidak, wajib kurs > 0.
  const kurs = po && po.currency !== "IDR" ? po.rateToIdr : currency === "IDR" ? 1 : rateToIdr;
  if (kurs <= 0) redirect("/app/pengadaan?err=kurs");

  const nomorInternal = number; // nomor faktur versi pemasok
  const nomorSistem = await nomorBerikut(user.tenantId, "INV-SUP");

  const hasil = await db.$transaction(async (tx) => {
    // Validasi baris merujuk baris PO milik tenant (IDOR guard).
    const barisPoIds = new Set(po?.lines.map((l) => l.id) ?? []);
    for (const b of baris) {
      if (b.orderLineId && !barisPoIds.has(b.orderLineId)) return { ok: false as const, reason: "baris_asing" };
    }

    // Three-way match: qtyReceived kumulatif dari GR posted.
    const matchLines: MatchInputLine[] = [];
    const detailBaris: { orderLineId?: number; description: string; qty: number; unitPriceAmount: number; lineTotalAmount: number }[] = [];
    let totalIdr = 0;
    for (const b of baris) {
      const lineTotal = b.qty * b.unitPrice;
      totalIdr += lineTotal;
      const linePo = b.orderLineId ? po?.lines.find((l) => l.id === b.orderLineId) : null;
      if (linePo) {
        const agg = await tx.goodsReceiptLine.aggregate({
          where: { orderLineId: linePo.id, goodsReceipt: { status: "posted", tenantId: user.tenantId } },
          _sum: { qtyReceived: true },
        });
        matchLines.push({
          orderLineId: linePo.id,
          qtyOrdered: linePo.qty,
          unitPriceOrdered: Math.round(linePo.unitPriceAmount * kurs), // harga PO → IDR utk perbandingan
          qtyReceived: agg._sum.qtyReceived ?? 0,
          qtyInvoiced: b.qty,
          unitPriceInvoiced: b.unitPrice,
        });
      }
      detailBaris.push({ orderLineId: b.orderLineId, description: b.description, qty: b.qty, unitPriceAmount: b.unitPrice, lineTotalAmount: lineTotal });
    }

    const match = po ? threeWayMatch(matchLines) : null;
    const amountIdr = Math.round(totalIdr * kurs);

    const jurnal = await postJournal(tx, {
      tenantId: user.tenantId,
      memo: `Faktur pemasok ${nomorSistem} (${supplier.displayName}) — ${match ? match.status : "tanpa PO"}`,
      source: "AUTO_SUPPLIER_INVOICE",
      refType: "SupplierInvoice",
      refId: nomorSistem,
      lines: (() => {
        // Baris item gudang → Persediaan (1-1500); sisanya → Beban Operasional (5-5100).
        const itemTotal = detailBaris
          .filter((b) => b.orderLineId && po?.lines.find((l) => l.id === b.orderLineId)?.inventoryItemId)
          .reduce((s, b) => s + b.lineTotalAmount, 0);
        const out: { accountCode: string; debit?: number; credit?: number }[] = [];
        if (itemTotal > 0) out.push({ accountCode: "1-1500", debit: Math.round(itemTotal * kurs) });
        const jasa = totalIdr - itemTotal;
        if (jasa > 0) out.push({ accountCode: "5-5100", debit: Math.round(jasa * kurs) });
        out.push({ accountCode: "2-2100", credit: amountIdr });
        return out;
      })(),
    });

    await tx.supplierInvoice.create({
      data: {
        tenantId: user.tenantId, supplierId, supplierOrderId: po?.id ?? null,
        number: nomorInternal,
        invoiceDate: new Date(invoiceDate),
        dueDate: dueDate ? new Date(dueDate) : null,
        currency, amount: amountIdr, paidAmount: 0, status: "terbuka",
        matchStatus: match?.status ?? null,
        matchDetail: match ? match.detail.join(" | ") : "Faktur tanpa rujukan PO — tidak melewati 3-way match",
        note: `Terdaftar sistem ${nomorSistem}; jurnal ${jurnal}`,
        lines: { create: detailBaris },
      },
    });

    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "SUPPLIER_INVOICE_POSTED", subjectType: "SupplierInvoice", subjectId: nomorSistem,
      summary: `Faktur ${nomorInternal} (${nomorSistem}) Rp ${amountIdr.toLocaleString("id-ID")} — match ${match?.status ?? "tanpa PO"} — jurnal ${jurnal}`,
      meta: { nomorSistem, match: match?.status, amountIdr, jurnal },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "SupplierInvoice", aggregateId: nomorSistem,
      eventType: "SUPPLIER_INVOICE_POSTED", payload: { nomorSistem, match: match?.status, amountIdr },
    });
    return { ok: true as const, nomorSistem, matchStatus: match?.status ?? "tanpa_po" };
  });

  if (!hasil.ok) redirect(`/app/pengadaan?err=${hasil.reason}`);
  revalidatePath("/app/pengadaan");
  redirect(`/app/pengadaan?ok=${encodeURIComponent(hasil.nomorSistem)}&match=${hasil.matchStatus}`);
}
