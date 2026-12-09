"use server";

import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertAccess, isApprover } from "@/lib/permissions";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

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

type LineItem = { productId: string; qty: number; price: number };

async function sessionWithAccess() {
  const session = await getSession();
  if (!session) redirect("/login");
  assertAccess(session.role, "quotations");
  return session;
}

export async function createQuotation(formData: FormData) {
  await sessionWithAccess();
  const customerId = str(formData, "customerId");
  const items = JSON.parse(str(formData, "items") || "[]") as LineItem[];
  const discountPct = num(formData, "discount");
  const taxPct = num(formData, "tax");
  if (!customerId || items.length === 0) redirect("/quotations/new");

  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const discount = (subtotal * discountPct) / 100;
  const tax = ((subtotal - discount) * taxPct) / 100;
  const total = subtotal - discount + tax;

  const count = await db.quotation.count();
  const validUntil = str(formData, "validUntil");

  const quotation = await db.quotation.create({
    data: {
      number: nextNumber("QT", count),
      customerId,
      subtotal,
      discount,
      tax,
      total,
      validUntil: validUntil ? new Date(validUntil) : null,
      terms: str(formData, "terms") || null,
      notes: str(formData, "notes") || null,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          qty: Math.round(i.qty),
          price: i.price,
          total: i.qty * i.price,
        })),
      },
    },
  });

  revalidatePath("/quotations");
  redirect(`/quotations/${quotation.id}`);
}

export async function updateQuotationStatus(formData: FormData) {
  const session = await sessionWithAccess();
  const id = str(formData, "id");
  const status = str(formData, "status");
  const allowed = ["Draft", "Sent", "Approved", "Rejected"];
  if (!allowed.includes(status)) return;
  // Approval / rejection is an approver-level decision.
  if ((status === "Approved" || status === "Rejected") && !isApprover(session.role)) {
    throw new Error("Only Admin or Manager can approve/reject quotations.");
  }
  await db.quotation.update({ where: { id }, data: { status } });
  revalidatePath("/quotations");
  revalidatePath(`/quotations/${id}`);
}

export async function deleteQuotation(formData: FormData) {
  await sessionWithAccess();
  const id = str(formData, "id");
  const existing = await db.quotation.findUnique({ where: { id } });
  if (existing?.status === "Converted") {
    throw new Error("Converted quotations cannot be deleted.");
  }
  await db.quotation.delete({ where: { id } });
  revalidatePath("/quotations");
  redirect("/quotations");
}

/**
 * Convert an approved quotation into a Sales Order (+ Invoice).
 * Sequential writes — same PGlite-safe pattern as createOrder in actions.ts.
 */
export async function convertQuotationToOrder(formData: FormData) {
 const session=await sessionWithAccess();const id=str(formData,'id');const {convertNativeDocument}=await import('@/lib/golden-grain/native-document-conversion');const orderId=await convertNativeDocument('quotation',id,session.id);for(const p of ['/quotations','/sales','/invoices','/inventory','/dashboard','/finance'])revalidatePath(p);redirect(`/sales/${orderId}`);
}
