"use server";

import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertAccess, isApprover } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PRODUCTION_STAGES, type ProductionStage } from "@/lib/workflow-constants";

function str(formData: FormData, key: string) {
  return String(formData.get(key) || "").trim();
}
function num(formData: FormData, key: string) {
  const v = Number(formData.get(key));
  return Number.isFinite(v) ? v : 0;
}
function nextNumber(prefix: string, count: number) {
  return `${prefix}-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
}

async function sessionWithAccess() {
  const session = await getSession();
  if (!session) redirect("/login");
  assertAccess(session.role, "manufacturing");
  return session;
}

/* ----------------------------------- BOM ---------------------------------- */

type BomComponentInput = { productId: string; qtyPerUnit: number; scrapPct: number };

export async function createBom(formData: FormData) {
  await sessionWithAccess();
  const productId = str(formData, "productId");
  const components = JSON.parse(str(formData, "components") || "[]") as BomComponentInput[];
  if (!productId || components.length === 0) redirect("/manufacturing/bom/new");

  const count = await db.bom.count();
  const bom = await db.bom.create({
    data: {
      code: nextNumber("BOM", count),
      name: str(formData, "name"),
      productId,
      yieldQty: num(formData, "yieldQty") || 1,
      laborCost: num(formData, "laborCost"),
      machineCost: num(formData, "machineCost"),
      overheadCost: num(formData, "overheadCost"),
      notes: str(formData, "notes") || null,
      components: {
        create: components.map((c) => ({
          productId: c.productId,
          qtyPerUnit: c.qtyPerUnit,
          scrapPct: c.scrapPct || 0,
        })),
      },
    },
  });

  revalidatePath("/manufacturing");
  revalidatePath("/manufacturing/bom");
  redirect(`/manufacturing/bom/${bom.id}`);
}

export async function updateBomStatus(formData: FormData) {
  const session = await sessionWithAccess();
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!["Draft", "Approved"].includes(status)) return;
  if (status === "Approved" && !isApprover(session.role)) {
    throw new Error("Only Admin or Manager can approve a BOM.");
  }
  await db.bom.update({ where: { id }, data: { status } });
  revalidatePath("/manufacturing/bom");
  revalidatePath(`/manufacturing/bom/${id}`);
}

export async function deleteBom(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const count = await db.productionOrder.count({ where: { bomId: id } });
  if (count > 0) {
    throw new Error("BOM is used by production orders and cannot be deleted.");
  }
  await db.bom.delete({ where: { id } });
  revalidatePath("/manufacturing/bom");
  redirect("/manufacturing/bom");
}

/* ---------------------------- Production orders ---------------------------- */

export async function createProductionOrder(formData: FormData) {
  await sessionWithAccess();
  const productId = str(formData, "productId");
  const bomId = str(formData, "bomId") || null;
  const qty = num(formData, "qty");
  if (!productId || qty <= 0) redirect("/manufacturing/production-orders/new");

  const count = await db.productionOrder.count();
  const dueDate = str(formData, "dueDate");
  const orderId = str(formData, "orderId") || null;

  const po = await db.productionOrder.create({
    data: {
      number: nextNumber("MO", count),
      productId,
      bomId,
      qty,
      orderId,
      workCenter: str(formData, "workCenter") || null,
      dueDate: dueDate ? new Date(dueDate) : null,
      notes: str(formData, "notes") || null,
    },
  });

  revalidatePath("/manufacturing");
  revalidatePath("/manufacturing/production-orders");
  redirect(`/manufacturing/production-orders/${po.id}`);
}

export async function advanceStage(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const po = await db.productionOrder.findUnique({ where: { id } });
  if (!po) return;
  const idx = PRODUCTION_STAGES.indexOf(po.stage as ProductionStage);
  if (idx < 0 || idx >= PRODUCTION_STAGES.length - 1) return;
  const next = PRODUCTION_STAGES[idx + 1];
  await db.productionOrder.update({
    where: { id },
    data: {
      stage: next,
      startedAt: next === "ProductionStarted" ? new Date() : po.startedAt,
      completedAt: next === "ProductionCompleted" ? new Date() : po.completedAt,
    },
  });
  revalidatePath("/manufacturing");
  revalidatePath("/manufacturing/production-orders");
  revalidatePath(`/manufacturing/production-orders/${id}`);
}

/**
 * Issue materials per the BOM for the remaining planned qty.
 * Sequential writes (PGlite-safe); hard-blocks when stock is insufficient.
 */
export async function issueBomMaterials(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const po = await db.productionOrder.findUnique({
    where: { id },
    include: { bom: { include: { components: true } }, issues: true },
  });
  if (!po) throw new Error("Production order not found");
  if (!po.bom) throw new Error("Attach a BOM before issuing materials");

  const alreadyIssued = new Map<string, number>();
  for (const issue of po.issues) {
    alreadyIssued.set(issue.productId, (alreadyIssued.get(issue.productId) || 0) + issue.qty);
  }

  // Compute remaining requirement for the full order qty this call.
  const requirements = po.bom.components.map((c) => {
    const required = (c.qtyPerUnit * (1 + c.scrapPct / 100)) * po.qty;
    const remaining = Math.max(0, required - (alreadyIssued.get(c.productId) || 0));
    return { component: c, required, remaining };
  });

  // Fail fast on insufficient stock before touching anything.
  for (const { component, remaining } of requirements) {
    if (remaining <= 0) continue;
    const product = await db.product.findUnique({ where: { id: component.productId } });
    if (!product || product.stock < remaining) {
      throw new Error(
        `Insufficient stock for ${product?.name || "component"} (need ${remaining.toFixed(2)}, have ${product?.stock ?? 0})`
      );
    }
  }

  for (const { component, remaining } of requirements) {
    if (remaining <= 0) continue;
    const qty = Math.ceil(remaining * 1000) / 1000;
    await db.product.update({
      where: { id: component.productId },
      data: { stock: { decrement: Math.ceil(qty) } },
    });
    await db.materialIssue.create({
      data: {
        productionOrderId: po.id,
        productId: component.productId,
        qty,
        note: `BOM ${po.bom.code} × ${po.qty} (incl. ${component.scrapPct}% scrap)`,
      },
    });
    await db.inventoryTransaction.create({
      data: {
        productId: component.productId,
        delta: -Math.ceil(qty),
        reason: "MaterialIssue",
        refId: po.id,
        note: `Production order ${po.number}`,
      },
    });
  }

  if (["Planned", "MaterialRequested"].includes(po.stage)) {
    await db.productionOrder.update({ where: { id }, data: { stage: "MaterialIssued" } });
  }
  revalidatePath(`/manufacturing/production-orders/${id}`);
  revalidatePath("/manufacturing");
  revalidatePath("/inventory");
}

export async function recordInspection(formData: FormData) {
  await sessionWithAccess();
  const productionOrderId = str(formData, "productionOrderId");
  const kind = str(formData, "kind") || "Finished";
  const passed = str(formData, "passed") === "true";
  const rejectionReason = str(formData, "rejectionReason") || null;
  const inspector = str(formData, "inspector") || null;

  await db.qualityInspection.create({
    data: { productionOrderId, kind, passed, rejectionReason, inspector },
  });

  const po = await db.productionOrder.findUnique({ where: { id: productionOrderId } });
  if (po) {
    const idx = PRODUCTION_STAGES.indexOf(po.stage as ProductionStage);
    if (passed && po.stage !== "QualityInspection" && idx < PRODUCTION_STAGES.indexOf("QualityInspection")) {
      await db.productionOrder.update({
        where: { id: po.id },
        data: { stage: "QualityInspection" },
      });
    }
  }
  revalidatePath(`/manufacturing/production-orders/${productionOrderId}`);
}

/** Receive finished goods into stock and close the order. */
export async function receiveFinishedGoods(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const po = await db.productionOrder.findUnique({ where: { id } });
  if (!po) return;
  if (po.stage === "FinishedGoodsReceived") return;

  const qty = Math.max(1, Math.round(num(formData, "qty") || po.qty));
  await db.product.update({
    where: { id: po.productId },
    data: { stock: { increment: qty } },
  });
  await db.inventoryTransaction.create({
    data: {
      productId: po.productId,
      delta: qty,
      reason: "ProductionReceipt",
      refId: po.id,
      note: `Production order ${po.number}`,
    },
  });
  await db.productionOrder.update({
    where: { id },
    data: {
      stage: "FinishedGoodsReceived",
      completedQty: qty,
      completedAt: new Date(),
    },
  });
  revalidatePath(`/manufacturing/production-orders/${id}`);
  revalidatePath("/manufacturing");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}
