"use server";

import { createHash, createCipheriv, randomBytes } from "node:crypto";
import { imageFromForm } from "@/lib/media";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { getSession, COOKIE_NAME } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { assertAccess, type Module } from "@/lib/permissions";

async function guard(module: Module) {
  const session = await getSession();
  if (!session) redirect("/login");
  assertAccess(session.role, module);
}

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

/* ---------------------------------- Auth --------------------------------- */

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  redirect("/login");
}

/* -------------------------------- Products ------------------------------- */

const GST_RATES = [0, 5, 12, 18, 28, 40];
const UNITS = ["pcs", "kg", "g", "L", "ml", "box", "packet"];

async function productDataFromForm(formData: FormData) {
  const gst = num(formData, "gstRate");
  const active = ["on", "true", "1"].includes(str(formData, "active").toLowerCase());
  return {
    name: str(formData, "name"),
    sku: str(formData, "sku"),
    description: str(formData, "description") || null,
    hsn: str(formData, "hsn") || null,
    gstRate: GST_RATES.includes(gst) ? gst : 18,
    imageUrl: await imageFromForm(formData, "product"),
    active,
    categoryId: str(formData, "categoryId") || null,
    stock: Math.round(num(formData, "stock")),
    reorderLevel: Math.round(num(formData, "reorderLevel")),
    costPrice: num(formData, "costPrice"),
    salePrice: num(formData, "salePrice"),
    unit: (() => {
      const u = str(formData, "unit");
      return UNITS.includes(u) ? u : u || "pcs"; // keep legacy units intact on edit
    })(),
  };
}

export async function createProduct(formData: FormData) {
  await guard("inventory");
  const data = await productDataFromForm(formData);
  if (!data.name || !data.sku) {
    throw new Error("Product name and SKU are required.");
  }
  await db.product.create({ data });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  redirect("/inventory");
}

export async function updateProduct(formData: FormData) {
  await guard("inventory");
  const id = str(formData, "id");
  const data = await productDataFromForm(formData);
  if (!data.name || !data.sku) {
    throw new Error("Product name and SKU are required.");
  }
  await db.product.update({ where: { id }, data });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  redirect("/inventory");
}

export async function deleteProduct(formData: FormData) {
  await guard("inventory");
  const id = str(formData, "id");
  await db.product.delete({ where: { id } });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}

export async function createCategory(formData: FormData) {
  await guard("inventory");
  const name = str(formData, "name");
  if (!name) return;
  await db.category.create({
    data: { name, description: str(formData, "description") || null },
  });
  revalidatePath("/inventory");
}

export async function deleteCategory(formData: FormData) {
  await guard("inventory");
  const id = str(formData, "id");
  await db.category.delete({ where: { id } });
  revalidatePath("/inventory");
}

/* -------------------------------- Customers ------------------------------ */

async function nextCustomerCode() {
  const count = await db.customer.count();
  for (let i = count + 1; i < count + 10000; i++) {
    const code = `CUS${String(i).padStart(8, "0")}`;
    const exists = await db.customer.findUnique({ where: { customerCode: code } });
    if (!exists) return code;
  }
  return `CUS${String(Date.now()).slice(-8)}`;
}

async function validRef(model: "employee" | "customer", id: string | null) {
  if (!id) return null;
  const row =
    model === "employee"
      ? await db.employee.findUnique({ where: { id }, select: { id: true } })
      : await db.customer.findUnique({ where: { id }, select: { id: true } });
  return row?.id ?? null;
}

async function validProductIds(formData: FormData): Promise<string[]> {
  try {
    const ids = JSON.parse(str(formData, "preferredProductIds") || "[]") as string[];
    if (!Array.isArray(ids)) return [];
    const rows = await db.product.findMany({
      where: { id: { in: ids.slice(0, 50) } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

async function customerDataFromForm(formData: FormData) {
  const bool = (key: string) => {
    const v = str(formData, key).toLowerCase();
    return v === "on" || v === "true" || v === "1";
  };
  return {
    name: str(formData, "name"),
    imageUrl: await imageFromForm(formData, "customer"),
    shopOwnerName: str(formData, "shopOwnerName") || null,
    shopName: str(formData, "shopName") || null,
    email: str(formData, "email") || null,
    phone: str(formData, "phone") || null,
    mobile: str(formData, "mobile") || null,
    address: str(formData, "address") || null,
    city: str(formData, "city") || null,
    village: str(formData, "village") || null,
    district: str(formData, "district") || null,
    state: str(formData, "state") || null,
    postalCode: str(formData, "postalCode") || null,
    country: str(formData, "country") || null,

    territory: str(formData, "territory") || null,
    gstin: str(formData, "gstin") || null,
    beat: str(formData, "beat") || null,
    creditLimit: num(formData, "creditLimit"),
    active: bool("active"),
    isDistributor: bool("isDistributor"),
    isSuperStockist: bool("isSuperStockist"),
    notes: str(formData, "notes") || null,
  };
}

export async function createCustomer(formData: FormData) {
  await guard("sales");
  const data = await customerDataFromForm(formData);
  if (!data.name || !data.shopName || !data.phone) {
    throw new Error("Customer Name, Shop Name and Phone Number are required.");
  }
  const salesmanId = await validRef("employee", str(formData, "assignedSalesmanId") || null);
  const distributorId = await validRef("customer", str(formData, "assignedDistributorId") || null);
  const preferredIds = await validProductIds(formData);

  await db.customer.create({
    data: {
      ...data,
      customerCode: await nextCustomerCode(),
      assignedSalesmanId: salesmanId,
      assignedDistributorId: distributorId,
      preferredProducts: { connect: preferredIds.map((id) => ({ id })) },
    },
  });
  revalidatePath("/customers");
  redirect("/customers");
}

export async function updateCustomer(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const data = await customerDataFromForm(formData);
  if (!data.name || !data.shopName || !data.phone) {
    throw new Error("Customer Name, Shop Name and Phone Number are required.");
  }
  const salesmanId = await validRef("employee", str(formData, "assignedSalesmanId") || null);
  const distributorId = await validRef("customer", str(formData, "assignedDistributorId") || null);
  // A customer cannot be their own distributor.
  const distributor = distributorId === id ? null : distributorId;
  const preferredIds = await validProductIds(formData);

  await db.customer.update({
    where: { id },
    data: {
      ...data,
      assignedSalesmanId: salesmanId,
      assignedDistributorId: distributor,
      preferredProducts: { set: preferredIds.map((pid) => ({ id: pid })) },
    },
  });
  revalidatePath("/customers");
  redirect("/customers");
}

export async function deleteCustomer(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  await db.customer.delete({ where: { id } });
  revalidatePath("/customers");
}

/* -------------------------------- Suppliers ------------------------------ */

export async function createSupplier(formData: FormData) {
  await guard("purchases");
  await db.supplier.create({
    data: {
      name: str(formData, "name"),
      imageUrl: await imageFromForm(formData, "supplier"),
      email: str(formData, "email") || null,
      phone: str(formData, "phone") || null,
      address: str(formData, "address") || null,
      city: str(formData, "city") || null,
      gstin: str(formData, "gstin") || null,
    },
  });
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

export async function updateSupplier(formData: FormData) {
  await guard("purchases");
  const id = str(formData, "id");
  await db.supplier.update({
    where: { id },
    data: {
      name: str(formData, "name"),
      imageUrl: await imageFromForm(formData, "supplier"),
      email: str(formData, "email") || null,
      phone: str(formData, "phone") || null,
      address: str(formData, "address") || null,
      city: str(formData, "city") || null,
      gstin: str(formData, "gstin") || null,
    },
  });
  revalidatePath("/suppliers");
  redirect("/suppliers");
}

export async function deleteSupplier(formData: FormData) {
  await guard("purchases");
  const id = str(formData, "id");
  await db.supplier.delete({ where: { id } });
  revalidatePath("/suppliers");
}

/* -------------------------------- Employees ------------------------------ */

const EMPLOYEE_ROLES = ["Salesman", "Admin", "Super Stockist", "Distributor", "Manager"];
const DEPARTMENTS = ["Sales", "Operations", "Warehouse", "Finance", "Management", "Other"];

function parseReportsTo(value: string): { reportsToType: string | null; reportsToCustomerId: string | null } {
  const [type, id] = value.split(":");
  if ((type === "distributor" || type === "super_stockist") && id) {
    return { reportsToType: type, reportsToCustomerId: id };
  }
  return { reportsToType: null, reportsToCustomerId: null };
}

async function employeeDataFromForm(formData: FormData) {
  const role = str(formData, "role");
  const department = str(formData, "department");
  const active = ["on", "true", "1"].includes(str(formData, "active").toLowerCase());
  const joinRaw = str(formData, "joinDate");
  const joinDate = joinRaw ? new Date(joinRaw) : new Date();
  const { reportsToType, reportsToCustomerId } = parseReportsTo(str(formData, "reportsTo"));

  // Validate the chosen partner exists and carries the matching flag
  let validType: string | null = null;
  let validCustomerId: string | null = null;
  if (reportsToCustomerId) {
    const partner = await db.customer.findUnique({
      where: { id: reportsToCustomerId },
      select: { id: true, isDistributor: true, isSuperStockist: true },
    });
    const flagOk =
      partner &&
      ((reportsToType === "distributor" && partner.isDistributor) ||
        (reportsToType === "super_stockist" && partner.isSuperStockist));
    if (flagOk) {
      validType = reportsToType;
      validCustomerId = reportsToCustomerId;
    }
  }

  return {
    name: str(formData, "name"),
    imageUrl: await imageFromForm(formData, "employee"),
    email: str(formData, "email") || null,
    phone: str(formData, "phone") || null,
    department: DEPARTMENTS.includes(department) ? department : department || "Sales",
    role: EMPLOYEE_ROLES.includes(role) ? role : role || "Salesman",
    salary: num(formData, "salary"),
    territory: str(formData, "territory") || null,
    reportsToType: validType,
    reportsToCustomerId: validCustomerId,
    monthlyTarget: Math.max(0, num(formData, "monthlyTarget")),
    commissionPct: Math.max(0, num(formData, "commissionPct")),
    active,
    address: str(formData, "address") || null,
    joinDate: Number.isFinite(joinDate.getTime()) ? joinDate : new Date(),
  };
}

export async function createEmployee(formData: FormData) {
  await guard("employees");
  const data = await employeeDataFromForm(formData);
  if (!data.name || !data.email) {
    throw new Error("Full Name and Email are required.");
  }
  await db.employee.create({
    data: {
      ...data,
      status: data.active ? "Active" : "Inactive",
    },
  });
  revalidatePath("/employees");
  redirect("/employees");
}

export async function updateEmployee(formData: FormData) {
  await guard("employees");
  const id = str(formData, "id");
  const data = await employeeDataFromForm(formData);
  if (!data.name || !data.email) {
    throw new Error("Full Name and Email are required.");
  }
  const current = await db.employee.findUnique({ where: { id }, select: { status: true } });
  const status = data.active ? (current?.status === "Inactive" ? "Active" : current?.status || "Active") : "Inactive";
  await db.employee.update({
    where: { id },
    data: { ...data, status },
  });
  revalidatePath("/employees");
  redirect("/employees");
}

export async function deleteEmployee(formData: FormData) {
  await guard("employees");
  const id = str(formData, "id");
  await db.employee.delete({ where: { id } });
  revalidatePath("/employees");
}

/* -------------------------------- Attendance ------------------------------ */

const ATTENDANCE_STATUSES = ["Present", "Absent", "Half Day", "Leave"];
const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

function attendanceDate(value: string) {
  const d = new Date(`${value}T00:00:00`);
  return Number.isFinite(d.getTime()) ? d : null;
}

export async function saveAttendance(formData: FormData) {
  await guard("attendance");
  const dateRaw = str(formData, "date");
  const date = attendanceDate(dateRaw);
  if (!date) throw new Error("A valid attendance date is required.");

  const employees = await db.employee.findMany({
    where: { active: true },
    select: { id: true },
  });

  for (const emp of employees) {
    const statusRaw = str(formData, `status_${emp.id}`);
    const existing = await db.attendance.findUnique({
      where: { employeeId_date: { employeeId: emp.id, date } },
      select: { id: true },
    });

    if (!statusRaw || statusRaw === "Unmarked") {
      if (existing) await db.attendance.delete({ where: { id: existing.id } });
      continue;
    }
    if (!ATTENDANCE_STATUSES.includes(statusRaw)) continue;

    const checkIn = TIME_RE.test(str(formData, `in_${emp.id}`)) ? str(formData, `in_${emp.id}`) : null;
    const checkOut = TIME_RE.test(str(formData, `out_${emp.id}`)) ? str(formData, `out_${emp.id}`) : null;
    const notes = str(formData, `note_${emp.id}`) || null;

    await db.attendance.upsert({
      where: { employeeId_date: { employeeId: emp.id, date } },
      create: { employeeId: emp.id, date, status: statusRaw, checkIn, checkOut, notes },
      update: { status: statusRaw, checkIn, checkOut, notes },
    });
  }

  revalidatePath("/attendance");
  redirect(`/attendance?date=${dateRaw}&month=${dateRaw.slice(0, 7)}`);
}

export async function bulkMarkPresent(formData: FormData) {
  await guard("attendance");
  const dateRaw = str(formData, "date");
  const date = attendanceDate(dateRaw);
  if (!date) throw new Error("A valid attendance date is required.");

  const employees = await db.employee.findMany({
    where: { active: true },
    select: { id: true },
  });

  for (const emp of employees) {
    await db.attendance.upsert({
      where: { employeeId_date: { employeeId: emp.id, date } },
      create: { employeeId: emp.id, date, status: "Present" },
      update: { status: "Present" },
    });
  }

  revalidatePath("/attendance");
  redirect(`/attendance?date=${dateRaw}&month=${dateRaw.slice(0, 7)}`);
}

/* ---------------------------------- Sales -------------------------------- */

type LineItem = { productId: string; qty: number; price: number };

const ORDER_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
const PAYMENT_STATUSES = ["Unpaid", "Partial", "Paid"];
const PAYMENT_METHODS = ["Cash", "Credit", "UPI", "Bank Transfer", "Cheque"];

function whitelist(value: string, allowed: string[], fallback: string) {
  return allowed.includes(value) ? value : fallback;
}

function parseDateOrNull(value: string) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
}

export async function createOrder(formData: FormData) {
  await guard("sales");
  const customerId = str(formData, "customerId");
  const items = JSON.parse(str(formData, "items") || "[]") as LineItem[];
  const discountPct = num(formData, "discount");
  const taxPct = num(formData, "tax");
  const notes = str(formData, "notes") || null;
  const salesmanId = str(formData, "salesmanId") || null;
  const expectedDelivery = parseDateOrNull(str(formData, "expectedDelivery"));
  const orderDate = parseDateOrNull(str(formData, "orderDate")) || new Date();
  const status = whitelist(str(formData, "status"), ORDER_STATUSES, "Pending");
  const paymentStatus = whitelist(str(formData, "paymentStatus"), PAYMENT_STATUSES, "Unpaid");
  const paymentMethod = whitelist(str(formData, "paymentMethod"), PAYMENT_METHODS, "") || null;

  if (!customerId || items.length === 0) redirect("/sales/new");

  // Validate stock
  for (const it of items) {
    const p = await db.product.findUnique({ where: { id: it.productId } });
    if (!p || p.stock < it.qty) {
      throw new Error(`Insufficient stock for ${p?.name || "item"}`);
    }
  }

  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const discount = (subtotal * discountPct) / 100;
  const tax = ((subtotal - discount) * taxPct) / 100;
  const total = subtotal - discount + tax;

  const orderCount = await db.order.count();
  const invoiceCount = await db.invoice.count();
  const orderNumber = nextNumber("SO", orderCount);
  const invoiceNumber = nextNumber("INV", invoiceCount);

  // NOTE: sequential writes instead of an interactive transaction.
  // PGlite (local dev DB) multiplexes connections onto a single session,
  // which breaks Prisma interactive transactions ("Connection closed").
  // With real Postgres (Docker) you can safely wrap these in $transaction.
  const order = await db.order.create({
    data: {
      number: orderNumber,
      customerId,
      salesmanId,
      date: orderDate,
      expectedDelivery,
      status,
      paymentStatus,
      paymentMethod,
      subtotal,
      discount,
      tax,
      total,
      notes,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          price: i.price,
          total: i.qty * i.price,
        })),
      },
    },
  });
  for (const it of items) {
    await db.product.update({
      where: { id: it.productId },
      data: { stock: { decrement: it.qty } },
    });
  }
  await db.invoice.create({
    data: {
      number: invoiceNumber,
      orderId: order.id,
      customerId,
      amount: total,
      dueDate: new Date(Date.now() + 15 * 24 * 3600 * 1000),
    },
  });

  revalidatePath("/sales");
  revalidatePath("/dashboard");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  redirect("/sales");
}

export async function updateOrderStatus(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const status = str(formData, "status");
  const order = await db.order.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order) return;
  if(await db.ledgerEvent.findFirst({where:{linkedOrderId:id}}))throw new Error("Use the audited integration workflow for linked sales; financial records cannot be silently cancelled or deleted.");

  if (status === "Cancelled" && order.status !== "Cancelled") {
    // Sequential (see createOrder note about PGlite transactions).
    for (const it of order.items) {
      await db.product.update({
        where: { id: it.productId },
        data: { stock: { increment: it.qty } },
      });
    }
    await db.order.update({ where: { id }, data: { status } });
  } else {
    await db.order.update({ where: { id }, data: { status } });
  }
  revalidatePath("/sales");
  revalidatePath(`/sales/${id}`);
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}

export async function deleteOrder(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const order = await db.order.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order) return;
  if(await db.ledgerEvent.findFirst({where:{linkedOrderId:id}}))throw new Error("Use the audited integration workflow for linked sales; financial records cannot be silently cancelled or deleted.");
  // Sequential (see createOrder note about PGlite transactions).
  if (order.status !== "Cancelled") {
    for (const it of order.items) {
      await db.product.update({
        where: { id: it.productId },
        data: { stock: { increment: it.qty } },
      });
    }
  }
  // Invoice references the order — remove it first (FK constraint).
  await db.invoice.deleteMany({ where: { orderId: id } });
  await db.order.delete({ where: { id } });
  revalidatePath("/sales");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  redirect("/sales");
}

/* -------------------------------- Purchases ------------------------------ */

type PurchaseLine = {
  productId: string;
  count?: number;
  unit?: string;
  batchNo?: string;
  mfgDate?: string;
  expDate?: string;
  qty: number;
  freeQty?: number;
  price: number;
  discountPct?: number;
  taxLabel?: string;
  taxPct?: number;
  cessPct?: number;
};

const PAYMENT_TERMS = ["Custom", "Due On Receipt", "Net 15", "Net 30", "Net 45", "Net 60"];
const PAYMENT_TYPES = ["Cash", "UPI", "Bank Transfer", "Cheque", "Credit", "RTGS", "NEFT"];

export async function createPurchase(formData: FormData) {
  await guard("purchases");
  const supplierId = str(formData, "supplierId");
  const invDate = parseDateOrNull(str(formData, "billDate")) || new Date();
  const dueDate = parseDateOrNull(str(formData, "dueDate"));
  const supplierPoDate = parseDateOrNull(str(formData, "supplierPoDate"));
  const deliveryDate = parseDateOrNull(str(formData, "deliveryDate"));
  const notes = str(formData, "notes") || null;
  const reverseCharge = ["on", "true", "1"].includes(str(formData, "reverseCharge").toLowerCase());
  const billDiscountPct = Math.max(0, num(formData, "discountPct"));
  const copies = Math.max(1, Math.round(num(formData, "copies")) || 1);
  const paymentTerms = whitelist(str(formData, "paymentTerms"), PAYMENT_TERMS, "Custom");
  const paymentType = whitelist(str(formData, "paymentType"), PAYMENT_TYPES, "Credit");
  const ALLOWED_UNITS = new Set(["pcs", "kg", "g", "L", "ml", "box", "packet"]);
  const items = (JSON.parse(str(formData, "items") || "[]") as PurchaseLine[])
    .filter((i) => i.productId && i.qty > 0 && i.price >= 0)
    .map((i) => ({ ...i, unit: i.unit && ALLOWED_UNITS.has(i.unit) ? i.unit : undefined }));

  if (!supplierId || items.length === 0) redirect("/purchases/new");

  // Per-line math: base → line discount → taxable value → tax + cess
  const computed = items.map((i) => {
    const base = i.qty * i.price;
    const discountPct = Math.min(100, Math.max(0, i.discountPct ?? 0));
    const disc = (base * discountPct) / 100;
    const taxable = base - disc;
    const taxPct = Math.max(0, i.taxPct ?? 18);
    const cessPct = Math.max(0, i.cessPct ?? 0);
    const tax = (taxable * taxPct) / 100;
    const cess = (taxable * cessPct) / 100;
    return { ...i, base, discountPct, disc, taxable, taxPct, cessPct, tax, cess, lineTotal: taxable + tax + cess };
  });

  const subtotal = computed.reduce((s, c) => s + c.taxable, 0);
  const taxTotal = computed.reduce((s, c) => s + c.tax, 0);
  const cessTotal = computed.reduce((s, c) => s + c.cess, 0);
  const preBillDiscount = subtotal + taxTotal + cessTotal;
  const billDiscount = (preBillDiscount * billDiscountPct) / 100;
  const grand = preBillDiscount - billDiscount;
  const roundOff = Math.round(grand) - grand;
  const total = Math.round(grand);

  const count = await db.purchaseOrder.count();

  const created = await db.purchaseOrder.create({
    data: {
      number: nextNumber("PO", count),
      supplierId,
      date: invDate,
      total,
      notes,
      reverseCharge,
      supplierPoNo: str(formData, "supplierPoNo") || null,
      supplierPoDate,
      billNumber: str(formData, "billNumber") || null,
      billDate: invDate,
      billTime: str(formData, "billTime") || null,
      paymentTerms,
      dueDate,
      stateOfSupply: str(formData, "stateOfSupply") || null,
      ewayBillNo: str(formData, "ewayBillNo") || null,
      transportName: str(formData, "transportName") || null,
      vehicleNo: str(formData, "vehicleNo") || null,
      deliveryDate,
      deliveryLocation: str(formData, "deliveryLocation") || null,
      termsTitle: str(formData, "termsTitle") || null,
      terms: str(formData, "terms") || null,
      paymentType,
      referenceNo: str(formData, "referenceNo") || null,
      copies,
      discountPct: billDiscountPct,
      discountAmt: billDiscount,
      taxTotal,
      cessTotal,
      roundOff,
      items: {
        create: items.map((i, idx) => {
          const c = computed[idx];
          const mfg = parseDateOrNull(i.mfgDate || "");
          const exp = parseDateOrNull(i.expDate || "");
          return {
            productId: i.productId,
            qty: Math.round(i.qty),
            price: i.price,
            total: c.lineTotal,
            count: Math.max(1, Math.round(i.count || 1)),
            unit: i.unit || null,
            batchNo: i.batchNo || null,
            mfgDate: mfg,
            expDate: exp,
            freeQty: Math.max(0, i.freeQty ?? 0),
            discountPct: c.discountPct,
            taxLabel: i.taxLabel || "GST@18%",
            taxPct: c.taxPct,
            cessPct: c.cessPct,
          };
        }),
      },
    },
  });
  revalidatePath("/purchases");
  redirect(`/purchases/${created.id}`);
}

export async function updatePurchaseStatus(formData: FormData) {
  await guard("purchases");
  const id=str(formData,"id"),status=str(formData,"status");
  if(!["Received","Cancelled"].includes(status))throw new Error("Invalid purchase transition");
  // Claim Ordered -> Received once, then increase all SKU quantities atomically.
  if(status==="Received")await db.$executeRaw(Prisma.sql`
    WITH receipt AS(UPDATE "PurchaseOrder" SET status='Received',"updatedAt"=NOW() WHERE id=${id} AND status='Ordered' RETURNING id),
    quantities AS(SELECT "productId",sum(qty)::integer AS qty FROM "PurchaseItem" WHERE "purchaseId" IN(SELECT id FROM receipt) GROUP BY "productId")
    UPDATE "Product" p SET stock=stock+q.qty,"updatedAt"=NOW() FROM quantities q WHERE p.id=q."productId"`);
  else await db.purchaseOrder.updateMany({where:{id,status:"Ordered",paidAmount:0},data:{status:"Cancelled"}});
  revalidatePath("/purchases");revalidatePath("/inventory");revalidatePath("/dashboard");
}

export async function deletePurchase(formData: FormData) {
  await guard("purchases");
  const id=str(formData,"id");
  // Financial or received documents are audit records, not deletable drafts.
  await db.$executeRaw(Prisma.sql`DELETE FROM "PurchaseOrder" p WHERE p.id=${id} AND p.status IN('Ordered','Cancelled') AND p."paidAmount"=0
    AND NOT EXISTS(SELECT 1 FROM "PurchasePayment" WHERE "purchaseId"=p.id)
    AND NOT EXISTS(SELECT 1 FROM "LedgerEvent" WHERE "linkedPurchaseId"=p.id)`);
  revalidatePath("/purchases");
}

/* ---------------------------------- Finance ------------------------------ */

export async function recordPayment(formData: FormData) {
  await guard("finance");
  const invoiceId = str(formData, "invoiceId");
  const amount = num(formData, "amount");
  const method = whitelist(str(formData, "method"), PAYMENT_METHODS2, "UPI");
  const reference = str(formData, "reference") || null;
  if (!invoiceId || amount <= 0) return;
  await applyPayment(invoiceId, amount, method, reference, null, new Date());
  revalidatePath("/finance");
  revalidatePath("/sales");
  revalidatePath("/dashboard");
  revalidatePath("/payments");
  revalidatePath("/invoices");
}

export async function createExpense(formData: FormData) {
  await guard("finance");
  await db.expense.create({
    data: {
      title: str(formData, "title"),
      category: str(formData, "category") || "General",
      amount: num(formData, "amount"),
      date: new Date(str(formData, "date") || new Date().toISOString()),
      notes: str(formData, "notes") || null,
    },
  });
  revalidatePath("/finance");
  revalidatePath("/dashboard");
}

export async function deleteExpense(formData: FormData) {
  await guard("finance");
  const id = str(formData, "id");
  await db.expense.delete({ where: { id } });
  revalidatePath("/finance");
  revalidatePath("/dashboard");
}

/* ---------------------------------- Users -------------------------------- */

export async function createUser(formData: FormData) {
  await guard("settings");
  const email = str(formData, "email").toLowerCase();
  const password = str(formData, "password");
  const hashed = await bcrypt.hash(password, 10);
  await db.user.create({
    data: {
      name: str(formData, "name"),
      email,
      password: hashed,
      role: str(formData, "role") || "Staff",
    },
  });
  revalidatePath("/settings");
}

export async function deleteUser(formData: FormData) {
  await guard("settings");
  const id = str(formData, "id");
  const session = await getSession();
  if (session && session.id === id) return; // cannot delete self
  await db.user.delete({ where: { id } });
  revalidatePath("/settings");
}

export async function changePassword(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/login");
  const current = str(formData, "currentPassword");
  const next = str(formData, "newPassword");
  const user = await db.user.findUnique({ where: { id: session.id } });
  if (!user) return;
  const ok = await bcrypt.compare(current, user.password);
  if (!ok || next.length < 6) return;
  await db.user.update({
    where: { id: session.id },
    data: { password: await bcrypt.hash(next, 10) },
  });
  revalidatePath("/settings");
}

/* --------------------------------- Settings ------------------------------ */

export async function updateSettings(formData: FormData) {
  await guard("settings");
  const logo = await imageFromForm(formData, "company", "company_logo");
  if (logo !== undefined) await db.setting.upsert({ where: { key: "company_logo" }, update: { value: logo || "" }, create: { key: "company_logo", value: logo || "" } });
  const keys = [
    "company_name",
    "company_email",
    "company_phone",
    "company_address",
    "company_gstin",
    "monthly_sales_target",
  ];
  for (const key of keys) {
    await db.setting.upsert({
      where: { key },
      update: { value: str(formData, key) },
      create: { key, value: str(formData, key) },
    });
  }
  revalidatePath("/settings");
  revalidatePath("/", "layout");
}

/* --------------------- Sales documents (Orders section) ----------------- */

const PAYMENT_METHODS2 = ["Cash", "Credit", "UPI", "Bank Transfer", "Cheque"];

function lineTotals(items: LineItem[], discountPct: number, taxPct: number) {
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const discount = (subtotal * Math.max(0, discountPct)) / 100;
  const tax = ((subtotal - discount) * Math.max(0, taxPct)) / 100;
  return { subtotal, discount, tax, total: subtotal - discount + tax };
}

/** Shared order-placement path — sequential writes, no interactive transaction. */
async function placeOrderFromData(d: {
  customerId: string;
  items: LineItem[];
  discount: number;
  tax: number;
  total: number;
  notes: string | null;
  salesmanId?: string | null;
  expectedDelivery?: Date | null;
  orderDate?: Date;
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string | null;
}) {
  for (const it of d.items) {
    const p = await db.product.findUnique({ where: { id: it.productId } });
    if (!p || p.stock < it.qty) {
      throw new Error(`Insufficient stock for ${p?.name || "item"}`);
    }
  }
  const orderNumber = nextNumber("SO", await db.order.count());
  const invoiceNumber = nextNumber("INV", await db.invoice.count());
  const order = await db.order.create({
    data: {
      number: orderNumber,
      customerId: d.customerId,
      salesmanId: d.salesmanId || null,
      date: d.orderDate || new Date(),
      expectedDelivery: d.expectedDelivery || null,
      status: d.status || "Pending",
      paymentStatus: d.paymentStatus || "Unpaid",
      paymentMethod: d.paymentMethod || null,
      subtotal: d.items.reduce((s, i) => s + i.qty * i.price, 0),
      discount: d.discount,
      tax: d.tax,
      total: d.total,
      notes: d.notes,
      items: {
        create: d.items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          price: i.price,
          total: i.qty * i.price,
        })),
      },
    },
  });
  for (const it of d.items) {
    await db.product.update({
      where: { id: it.productId },
      data: { stock: { decrement: it.qty } },
    });
  }
  await db.invoice.create({
    data: {
      number: invoiceNumber,
      orderId: order.id,
      customerId: d.customerId,
      amount: d.total,
      dueDate: new Date(Date.now() + 15 * 24 * 3600 * 1000),
    },
  });
  revalidatePath("/sales");
  revalidatePath("/dashboard");
  revalidatePath("/inventory");
  revalidatePath("/finance");
  revalidatePath("/invoices");
  return order;
}

/* -------------------------------- Proforma ------------------------------- */

export async function createProforma(formData: FormData) {
  await guard("sales");
  const customerId = str(formData, "customerId");
  const items = JSON.parse(str(formData, "items") || "[]") as LineItem[];
  const discountPct = num(formData, "discount");
  const taxPct = num(formData, "tax");
  const validUntil = parseDateOrNull(str(formData, "validUntil"));
  const date = parseDateOrNull(str(formData, "date")) || new Date();
  const terms = str(formData, "terms") || null;
  const notes = str(formData, "notes") || null;
  if (!customerId || items.length === 0) redirect("/proforma/new");

  const { subtotal, discount, tax, total } = lineTotals(items, discountPct, taxPct);
  const count = await db.proformaInvoice.count();
  await db.proformaInvoice.create({
    data: {
      number: nextNumber("PF", count),
      customerId,
      date,
      validUntil,
      subtotal,
      discount,
      tax,
      total,
      terms,
      notes,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          price: i.price,
          total: i.qty * i.price,
        })),
      },
    },
  });
  revalidatePath("/proforma");
  redirect("/proforma");
}

export async function setProformaStatus(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!["Draft", "Sent", "Paid", "Cancelled"].includes(status)) return;
  const pf = await db.proformaInvoice.findUnique({ where: { id }, select: { status: true } });
  if (!pf || pf.status === "Converted") return;
  await db.proformaInvoice.update({ where: { id }, data: { status } });
  revalidatePath("/proforma");
  revalidatePath(`/proforma/${id}`);
}

export async function convertProformaToOrder(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const pf = await db.proformaInvoice.findUnique({ where: { id }, include: { items: true } });
  if (!pf || pf.status === "Converted" || pf.status === "Cancelled") redirect("/proforma");
  const items: LineItem[] = pf!.items.map((i) => ({ productId: i.productId, qty: i.qty, price: i.price }));
  const notes = `${pf!.notes ? pf!.notes + "\n" : ""}Converted from ${pf!.number}`.trim();
  const order = await placeOrderFromData({
    customerId: pf!.customerId,
    items,
    discount: pf!.discount,
    tax: pf!.tax,
    total: pf!.total,
    notes,
  });
  await db.proformaInvoice.update({ where: { id }, data: { status: "Converted", orderId: order.id } });
  revalidatePath("/proforma");
  redirect(`/sales/${order.id}`);
}

export async function deleteProforma(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const pf = await db.proformaInvoice.findUnique({ where: { id }, select: { status: true } });
  if (!pf || pf.status === "Converted") return; // keep the audit trail
  await db.proformaInvoice.delete({ where: { id } });
  revalidatePath("/proforma");
  redirect("/proforma");
}

/* -------------------------------- Invoice -------------------------------- */

export async function createInvoiceManual(formData: FormData) {
  await guard("sales");
  const customerId = str(formData, "customerId");
  const amount = num(formData, "amount");
  const notes = str(formData, "notes") || null;
  const dueDate = parseDateOrNull(str(formData, "dueDate")) || new Date(Date.now() + 15 * 24 * 3600 * 1000);
  if (!customerId || amount <= 0) redirect("/invoices/new");
  const count = await db.invoice.count();
  const invoice = await db.invoice.create({
    data: {
      number: nextNumber("INV", count),
      customerId,
      amount,
      dueDate,
    },
  });
  // notes are carried in the payment/notes of finance — keep the record clean; log as expense note not needed
  void notes;
  revalidatePath("/invoices");
  revalidatePath("/finance");
  redirect(`/invoices/${invoice.id}`);
}

export async function deleteInvoice(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const inv = await db.invoice.findUnique({ where: { id }, select: { paidAmount: true, orderId: true } });
  if (!inv || inv.paidAmount > 0 || inv.orderId) return; // manual, unpaid invoices only
  await db.invoice.delete({ where: { id } });
  revalidatePath("/invoices");
  revalidatePath("/finance");
  redirect("/invoices");
}

/* -------------------------------- Payments ------------------------------- */

async function applyPayment(invoiceId: string, amount: number, method: string, reference: string | null, notes: string | null, date: Date) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv || amount <= 0) return null;
  const payNumber = nextNumber("PAY", await db.payment.count());
  const paid = Math.min(inv.amount, inv.paidAmount + amount);
  const status = paid >= inv.amount ? "Paid" : "Partial";
  await db.payment.create({
    data: {
      number: payNumber,
      invoiceId,
      amount,
      method,
      reference,
      notes,
      date,
    },
  });
  await db.invoice.update({ where: { id: invoiceId }, data: { paidAmount: paid, status } });
  return status;
}

export async function createPayment(formData: FormData) {
  await guard("sales");
  const invoiceId = str(formData, "invoiceId");
  const amount = num(formData, "amount");
  const method = whitelist(str(formData, "method"), PAYMENT_METHODS2, "UPI");
  const reference = str(formData, "reference") || null;
  const notes = str(formData, "notes") || null;
  const date = parseDateOrNull(str(formData, "date")) || new Date();
  if (!invoiceId || amount <= 0) redirect("/payments/new");
  await applyPayment(invoiceId, amount, method, reference, notes, date);
  revalidatePath("/payments");
  revalidatePath("/invoices");
  revalidatePath("/finance");
  revalidatePath(`/invoices/${invoiceId}`);
  redirect(`/invoices/${invoiceId}`);
}

export async function deletePayment(formData: FormData) {
  await guard("finance");
  const id = str(formData, "id");
  const pay = await db.payment.findUnique({ where: { id } });
  if (!pay) return;
  const inv = await db.invoice.findUnique({ where: { id: pay.invoiceId } });
  await db.payment.delete({ where: { id } });
  if (inv) {
    const paid = Math.max(0, inv.paidAmount - pay.amount);
    const status = paid <= 0 ? "Unpaid" : paid >= inv.amount ? "Paid" : "Partial";
    await db.invoice.update({ where: { id: inv.id }, data: { paidAmount: paid, status } });
  }
  revalidatePath("/payments");
  revalidatePath("/invoices");
  revalidatePath("/finance");
  revalidatePath(`/invoices/${pay.invoiceId}`);
}

/* ------------------------------ Delivery Challan -------------------------- */

export async function createChallan(formData: FormData) {
  await guard("sales");
  const customerId = str(formData, "customerId");
  const orderId = str(formData, "orderId") || null;
  const carrier = str(formData, "carrier") || null;
  const vehicleNo = str(formData, "vehicleNo") || null;
  const driverName = str(formData, "driverName") || null;
  const notes = str(formData, "notes") || null;
  const date = parseDateOrNull(str(formData, "date")) || new Date();
  const raw = JSON.parse(str(formData, "items") || "[]") as { productId: string; qty: number; unit?: string }[];
  const items = raw.filter((i) => i.productId && i.qty > 0);
  if (!customerId || items.length === 0) redirect("/challans/new");

  const count = await db.deliveryChallan.count();
  const challan = await db.deliveryChallan.create({
    data: {
      number: nextNumber("DC", count),
      orderId,
      customerId,
      date,
      carrier,
      vehicleNo,
      driverName,
      notes,
      items: {
        create: items.map((i) => ({ productId: i.productId, qty: Math.round(i.qty), unit: i.unit || null })),
      },
    },
  });
  revalidatePath("/challans");
  redirect(`/challans/${challan.id}`);
}

export async function setChallanStatus(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!["Dispatched", "Delivered", "Cancelled"].includes(status)) return;
  await db.deliveryChallan.update({ where: { id }, data: { status } });
  revalidatePath("/challans");
  revalidatePath(`/challans/${id}`);
}

export async function deleteChallan(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const dc = await db.deliveryChallan.findUnique({ where: { id }, select: { status: true } });
  if (!dc || dc.status === "Delivered") return;
  await db.deliveryChallan.delete({ where: { id } });
  revalidatePath("/challans");
  redirect("/challans");
}

/* ------------------------------- Sales Return ----------------------------- */

export async function createReturn(formData: FormData) {
  await guard("sales");
  const customerId = str(formData, "customerId");
  const orderId = str(formData, "orderId") || null;
  const reason = str(formData, "reason") || null;
  const notes = str(formData, "notes") || null;
  const date = parseDateOrNull(str(formData, "date")) || new Date();
  const discountPct = num(formData, "discount");
  const taxPct = num(formData, "tax");
  const items = JSON.parse(str(formData, "items") || "[]") as LineItem[];
  if (!customerId || items.length === 0) redirect("/returns/new");

  const { subtotal, tax, total } = lineTotals(items, discountPct, taxPct);
  const count = await db.salesReturn.count();
  const ret = await db.salesReturn.create({
    data: {
      number: nextNumber("SR", count),
      orderId,
      customerId,
      date,
      reason,
      notes,
      subtotal,
      tax,
      total,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          price: i.price,
          total: i.qty * i.price,
        })),
      },
    },
  });
  revalidatePath("/returns");
  redirect(`/returns/${ret.id}`);
}

export async function setReturnStatus(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const status = str(formData, "status");
  if (!["Requested", "Received", "Refunded", "Rejected"].includes(status)) return;
  const current = await db.salesReturn.findUnique({ where: { id }, include: { items: true } });
  if (!current) return;
  // Restock exactly once: when the return moves into Received and hasn't been restocked yet.
  if (status === "Received" && !current.restockedAt && current.status !== "Received") {
    for (const it of current.items) {
      await db.product.update({
        where: { id: it.productId },
        data: { stock: { increment: it.qty } },
      });
    }
    await db.salesReturn.update({ where: { id }, data: { status, restockedAt: new Date() } });
  } else {
    await db.salesReturn.update({ where: { id }, data: { status } });
  }
  revalidatePath("/returns");
  revalidatePath(`/returns/${id}`);
  revalidatePath("/inventory");
}

export async function deleteReturn(formData: FormData) {
  await guard("sales");
  const id = str(formData, "id");
  const ret = await db.salesReturn.findUnique({ where: { id }, select: { restockedAt: true } });
  if (!ret || ret.restockedAt) return; // stock already moved — keep the record
  await db.salesReturn.delete({ where: { id } });
  revalidatePath("/returns");
  redirect("/returns");
}

export async function updateMyProfile(formData: FormData) {
  const user = await getSession();
  if (!user) redirect("/login");
  const name = str(formData, "name");
  if (!name) throw Error("Name is required");
  await db.user.update({ where: { id: user.id }, data: { name, avatar: await imageFromForm(formData, "user", "avatar") } });
  revalidatePath("/", "layout");
}

export async function updateUserImage(formData: FormData) {
  await guard("settings");
  await db.user.update({ where: { id: str(formData, "id") }, data: { avatar: await imageFromForm(formData, "user", "avatar") } });
  revalidatePath("/", "layout");
}

export async function updateMapGeocoding(formData: FormData) {
  await guard("settings");
  const remove = formData.get("remove_geocoder") === "on";
  const apiKey = str(formData, "geoapify_key");
  if (remove) {
    await db.setting.deleteMany({where:{key:"geocoder_api_key_encrypted"}});
  } else if (apiKey) {
    if (!process.env.JWT_SECRET) throw Error("Configure JWT_SECRET before storing a provider key.");
    if (!/^[A-Za-z0-9_-]{16,256}$/.test(apiKey)) throw Error("Invalid provider key format.");
    const key = createHash("sha256").update(process.env.JWT_SECRET).digest();
    const iv = randomBytes(12);const cipher = createCipheriv("aes-256-gcm",key,iv);
    const body = Buffer.concat([cipher.update(apiKey),cipher.final()]);
    const value = [iv,cipher.getAuthTag(),body].map(v=>v.toString("base64")).join(".");
    await db.setting.upsert({where:{key:"geocoder_api_key_encrypted"},create:{key:"geocoder_api_key_encrypted",value},update:{value}});
    await db.geocodeCache.deleteMany({where:{status:{in:["error","processing"]}}});
  }
  revalidatePath("/settings");
}
