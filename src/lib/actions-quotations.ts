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
  await sessionWithAccess();
  const id = str(formData, "id");
  const quote = await db.quotation.findUnique({
    where: { id },
    include: { items: true, customer: true },
  });
  if (!quote) return;
  if (quote.status === "Converted") return;

  // Validate stock for every line before mutating anything.
  for (const item of quote.items) {
    const p = await db.product.findUnique({ where: { id: item.productId } });
    if (!p || p.stock < item.qty) {
      throw new Error(`Insufficient stock for ${p?.name || "item"}`);
    }
  }

  const orderCount = await db.order.count();
  const orderNumber = nextNumber("SO", orderCount);
  const invoiceCount = await db.invoice.count();
  const invoiceNumber = nextNumber("INV", invoiceCount);

  const order = await db.order.create({
    data: {
      number: orderNumber,
      customerId: quote.customerId,
      subtotal: quote.subtotal,
      discount: quote.discount,
      tax: quote.tax,
      total: quote.total,
      status: "Confirmed",
      notes: `From quotation ${quote.number}`,
      items: {
        create: quote.items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          price: i.price,
          total: i.total,
        })),
      },
    },
  });
  for (const item of quote.items) {
    await db.product.update({
      where: { id: item.productId },
      data: { stock: { decrement: item.qty } },
    });
    await db.inventoryTransaction.create({
      data: {
        productId: item.productId,
        delta: -item.qty,
        reason: "Sale",
        refId: order.id,
        note: `Order ${order.number} (from ${quote.number})`,
      },
    });
  }
  const invoice = await db.invoice.create({
    data: {
      number: invoiceNumber,
      orderId: order.id,
      customerId: quote.customerId,
      amount: quote.total,
      dueDate: new Date(Date.now() + 15 * 24 * 3600 * 1000),
    },
  });

  await db.quotation.update({
    where: { id },
    data: { status: "Converted", orderId: order.id },
  });

  revalidatePath("/quotations");
  revalidatePath("/sales");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  revalidatePath("/dashboard");
  redirect(`/sales/${order.id}`);
}
