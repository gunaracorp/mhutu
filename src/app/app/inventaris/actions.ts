"use server";

// Aksi modul Inventaris — F015 (kartu stok append-only) + F016 (kit per keberangkatan).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { logAudit, emitOutbox } from "@/lib/audit";
import { terapkanMovement } from "@/lib/inventaris";

export async function tambahItem(formData: FormData) {
  const user = await requireUser("inventaris");
  const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();
  const unit = String(formData.get("unit") ?? "pcs").trim() || "pcs";
  const category = String(formData.get("category") ?? "perlengkapan");
  const reorderPoint = Number(formData.get("reorderPoint") ?? 0) || 0;
  const unitCostAmount = Number(formData.get("unitCostAmount") ?? 0) || 0;
  if (!sku || !name) redirect("/app/inventaris?err=isi");

  const ada = await db.inventoryItem.findFirst({ where: { tenantId: user.tenantId, sku } });
  if (ada) redirect("/app/inventaris?err=sku_ada");

  await db.$transaction(async (tx) => {
    await tx.inventoryItem.create({
      data: { tenantId: user.tenantId, sku, name, unit, category, reorderPoint, unitCostAmount },
    });
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "INVENTORY_ITEM_ADDED",
      subjectType: "InventoryItem", subjectId: sku,
      summary: `Item inventaris ${name} (${sku}) terdaftar`,
    });
  });
  revalidatePath("/app/inventaris");
  redirect("/app/inventaris");
}

// Movement append-only (PEMBELIAN +, PENGELUARAN −, PENGEMBALIAN +, PENYESUAIAN ±).
export async function catatMovement(formData: FormData) {
  const user = await requireUser("inventaris");
  const itemId = Number(formData.get("itemId"));
  const kind = String(formData.get("kind") ?? "");
  const qty = Number(formData.get("qty") ?? 0) || 0;
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!Number.isInteger(itemId) || !kind) redirect("/app/inventaris?err=isi");
  if (qty === 0) redirect("/app/inventaris?err=qty");

  const hasil = await db.$transaction(async (tx) => {
    const r = await terapkanMovement(tx, {
      tenantId: user.tenantId, itemId, kind, qty, note, actorName: user.name,
    });
    if (!r.ok) return r;
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "STOCK_MOVEMENT",
      subjectType: "InventoryItem", subjectId: String(itemId),
      summary: `${kind} ${qty > 0 ? "+" : ""}${qty} — saldo ${r.balanceAfter}`,
      meta: { kind, qty, balanceAfter: r.balanceAfter },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId,
      aggregateType: "StockMovement", aggregateId: String(itemId),
      eventType: "STOCK_MOVEMENT", payload: { itemId, kind, qty, balanceAfter: r.balanceAfter },
    });
    return r;
  });
  if (!hasil.ok) redirect(`/app/inventaris?err=${hasil.reason}`);
  revalidatePath("/app/inventaris");
  redirect("/app/inventaris");
}

// F016 — simpan kebutuhan kit per keberangkatan (qtyPerPilgrim).
export async function simpanKit(formData: FormData) {
  const user = await requireUser("inventaris");
  const departureId = Number(formData.get("departureId"));
  const itemId = Number(formData.get("itemId"));
  const qtyPerPilgrim = Number(formData.get("qtyPerPilgrim") ?? 1) || 0;
  if (!Number.isInteger(departureId) || !Number.isInteger(itemId) || qtyPerPilgrim <= 0) {
    redirect("/app/inventaris?err=isi");
  }
  const dep = await db.departure.findFirst({ where: { id: departureId, tenantId: user.tenantId } });
  const item = await db.inventoryItem.findFirst({ where: { id: itemId, tenantId: user.tenantId } });
  if (!dep || !item) redirect("/app/inventaris?err=tidak_ditemukan");

  await db.$transaction(async (tx) => {
    const existing = await tx.kitRequirement.findFirst({
      where: { departureId, itemId },
    });
    if (existing) {
      await tx.kitRequirement.update({ where: { id: existing.id }, data: { qtyPerPilgrim } });
    } else {
      await tx.kitRequirement.create({ data: { departureId, itemId, qtyPerPilgrim } });
    }
    await logAudit(tx, {
      tenantId: user.tenantId,
      actorName: user.name, actorRole: user.role,
      actionCode: "KIT_REQUIREMENT_SET",
      subjectType: "Departure", subjectId: dep.code,
      summary: `Kit ${item.name}: ${qtyPerPilgrim} ${item.unit}/jamaah untuk ${dep.code}`,
    });
  });
  revalidatePath("/app/inventaris");
  redirect("/app/inventaris");
}

// ===== Batch 9 (ADR-040) — Gudang =====
export async function tambahGudang(formData: FormData) {
  const user = await requireUser("inventaris");
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();
  if (!code || !name) redirect("/app/inventaris?err=isi");
  const ada = await db.warehouse.findFirst({ where: { tenantId: user.tenantId, code } });
  if (ada) redirect("/app/inventaris?err=kode_ada");

  await db.$transaction(async (tx) => {
    await tx.warehouse.create({ data: { tenantId: user.tenantId, code, name } });
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "WAREHOUSE_ADDED", subjectType: "Warehouse", subjectId: code,
      summary: `Gudang ${name} (${code}) terdaftar`,
    });
  });
  revalidatePath("/app/inventaris");
  redirect("/app/inventaris");
}

// Transfer antar gudang: dua movement penanda (TRANSFER_OUT di asal, TRANSFER_IN di tujuan).
// Σ qty item GLOBAL tidak berubah — invariant qtyOnHand = Σ movement tetap terjaga.
export async function transferStok(formData: FormData) {
  const user = await requireUser("inventaris");
  const itemId = Number(formData.get("itemId"));
  const fromId = Number(formData.get("fromWarehouseId"));
  const toId = Number(formData.get("toWarehouseId"));
  const qty = Math.round(Number(formData.get("qty") ?? 0) || 0);
  if (!Number.isInteger(itemId) || qty <= 0 || fromId === toId) redirect("/app/inventaris?err=transfer_isi");

  const hasil = await db.$transaction(async (tx) => {
    const out = await terapkanMovement(tx, {
      tenantId: user.tenantId, itemId, kind: "TRANSFER_OUT", qty: -qty,
      warehouseId: fromId, refType: "Transfer", note: "Transfer keluar", actorName: user.name,
    });
    if (!out.ok) return { ok: false as const, reason: out.reason ?? "transfer_gagal" };
    const inp = await terapkanMovement(tx, {
      tenantId: user.tenantId, itemId, kind: "TRANSFER_IN", qty: qty,
      warehouseId: toId, refType: "Transfer", note: "Transfer masuk", actorName: user.name,
    });
    if (!inp.ok) return { ok: false as const, reason: inp.reason ?? "transfer_gagal" };
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "STOCK_TRANSFER", subjectType: "InventoryItem", subjectId: String(itemId),
      summary: `Transfer ${qty} unit antar gudang #${fromId} → #${toId}`,
      meta: { itemId, qty, fromId, toId },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "StockMovement", aggregateId: String(itemId),
      eventType: "STOCK_TRANSFER", payload: { itemId, qty, fromId, toId },
    });
    return out;
  });

  if (!hasil.ok) redirect(`/app/inventaris?err=${hasil.reason}`);
  revalidatePath("/app/inventaris");
  redirect("/app/inventaris");
}

// Stock opname: hitung fisik per item → movement PENYESUAIAN append-only utk baris berbeda.
export async function postingOpname(formData: FormData) {
  const user = await requireUser("inventaris");
  const warehouseIdRaw = Number(formData.get("warehouseId") ?? 0);
  const note = String(formData.get("note") ?? "").trim() || null;
  const tanggalOpname = String(formData.get("opnameAt") ?? "").trim();

  const lines: { itemId: number; qtySystem: number; qtyCounted: number; diff: number }[] = [];
  const items = await db.inventoryItem.findMany({ where: { tenantId: user.tenantId, status: "aktif" } });
  for (const it of items) {
    const countedRaw = formData.get(`count_${it.id}`);
    if (countedRaw === null || String(countedRaw).trim() === "") continue; // item tidak dihitung → dilewati
    const counted = Math.round(Number(countedRaw) || 0);
    if (counted < 0) redirect("/app/inventaris?err=qty");
    lines.push({ itemId: it.id, qtySystem: it.qtyOnHand, qtyCounted: counted, diff: counted - it.qtyOnHand });
  }
  if (lines.length === 0) redirect("/app/inventaris?err=tanpa_baris");

  const warehouseId = Number.isInteger(warehouseIdRaw) && warehouseIdRaw > 0 ? warehouseIdRaw : null;
  const tahun = new Date().getFullYear();
  const opnCount = await db.stockOpname.count({ where: { tenantId: user.tenantId, number: { startsWith: `OPN-${tahun}-` } } });
  const nomor = `OPN-${tahun}-${String(opnCount + 1).padStart(4, "0")}`;

  const hasil = await db.$transaction(async (tx) => {
    const opname = await tx.stockOpname.create({
      data: {
        tenantId: user.tenantId, warehouseId, number: nomor,
        opnameAt: tanggalOpname ? new Date(tanggalOpname) : new Date(),
        status: "posted", note, createdByName: user.name,
        lines: { create: lines },
      },
    });
    const gerak: string[] = [];
    for (const l of lines) {
      if (l.diff === 0) continue;
      const r = await terapkanMovement(tx, {
        tenantId: user.tenantId, itemId: l.itemId, kind: "PENYESUAIAN", qty: l.diff,
        warehouseId, refType: "StockOpname", refId: nomor,
        note: `Opname ${nomor}: sistem ${l.qtySystem} → fisik ${l.qtyCounted}`,
        actorName: user.name,
      });
      if (!r.ok) return { ok: false as const, reason: r.reason ?? "opname_gagal" };
      gerak.push(`item ${l.itemId}: ${l.qtySystem}→${l.qtyCounted}`);
    }
    await logAudit(tx, {
      tenantId: user.tenantId, actorName: user.name, actorRole: user.role,
      actionCode: "STOCK_OPNAME", subjectType: "StockOpname", subjectId: opname.publicId,
      summary: `Opname ${nomor}: ${lines.length} item dihitung, ${gerak.length} disesuaikan${gerak.length ? " — " + gerak.join("; ") : ""}`,
      meta: { nomor, lines: lines.length, adjustments: gerak.length },
    });
    await emitOutbox(tx, {
      tenantId: user.tenantId, aggregateType: "StockOpname", aggregateId: nomor,
      eventType: "STOCK_OPNAME_POSTED", payload: { nomor, lines: lines.length, adjustments: gerak.length },
    });
    return { ok: true as const, nomor };
  });

  if (!hasil.ok) redirect(`/app/inventaris?err=${hasil.reason}`);
  revalidatePath("/app/inventaris");
  redirect(`/app/inventaris?ok=${encodeURIComponent(hasil.nomor)}`);
}
