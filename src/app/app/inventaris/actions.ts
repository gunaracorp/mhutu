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
