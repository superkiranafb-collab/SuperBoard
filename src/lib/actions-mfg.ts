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
 const session=await sessionWithAccess();const {advanceNativeProduction}=await import('@/lib/golden-grain/native-manufacturing');const id=str(formData,'id');await advanceNativeProduction(id,session.id);for(const p of ['/manufacturing','/manufacturing/production-orders',`/manufacturing/production-orders/${id}`])revalidatePath(p);
}
export async function issueBomMaterials(formData: FormData) {
 const session=await sessionWithAccess();const {issueNativeMaterials}=await import('@/lib/golden-grain/native-manufacturing');const id=str(formData,'id');await issueNativeMaterials(id,session.id);for(const p of ['/manufacturing','/manufacturing/production-orders',`/manufacturing/production-orders/${id}`,'/inventory','/dashboard'])revalidatePath(p);
}
export async function recordInspection(formData: FormData) {
 const session=await sessionWithAccess();const {inspectNativeProduction}=await import('@/lib/golden-grain/native-manufacturing');const id=str(formData,'productionOrderId');await inspectNativeProduction(id,str(formData,'kind')||'Finished',str(formData,'passed')==='true',str(formData,'rejectionReason'),session.id);revalidatePath(`/manufacturing/production-orders/${id}`);
}
export async function receiveFinishedGoods(formData: FormData) {
 const session=await sessionWithAccess();const {receiveNativeFinishedGoods}=await import('@/lib/golden-grain/native-manufacturing');const id=str(formData,'id');await receiveNativeFinishedGoods(id,num(formData,'qty'),session.id);for(const p of ['/manufacturing','/manufacturing/production-orders',`/manufacturing/production-orders/${id}`,'/inventory','/dashboard'])revalidatePath(p);
}
