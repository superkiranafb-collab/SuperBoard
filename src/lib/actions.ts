"use server";

import { db } from "@/lib/db";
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

function productDataFromForm(formData: FormData) {
  const gst = num(formData, "gstRate");
  const active = ["on", "true", "1"].includes(str(formData, "active").toLowerCase());
  return {
    name: str(formData, "name"),
    sku: str(formData, "sku"),
    description: str(formData, "description") || null,
    hsn: str(formData, "hsn") || null,
    gstRate: GST_RATES.includes(gst) ? gst : 18,
    imageUrl: str(formData, "imageUrl") || null,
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
  const data = productDataFromForm(formData);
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
  const data = productDataFromForm(formData);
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

function customerDataFromForm(formData: FormData) {
  const bool = (key: string) => {
    const v = str(formData, key).toLowerCase();
    return v === "on" || v === "true" || v === "1";
  };
  return {
    name: str(formData, "name"),
    shopOwnerName: str(formData, "shopOwnerName") || null,
    shopName: str(formData, "shopName") || null,
    email: str(formData, "email") || null,
    phone: str(formData, "phone") || null,
    mobile: str(formData, "mobile") || null,
    address: str(formData, "address") || null,
    city: str(formData, "city") || null,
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
  const data = customerDataFromForm(formData);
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
  const data = customerDataFromForm(formData);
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

export async function createPurchase(formData: FormData) {
  await guard("purchases");
  const supplierId = str(formData, "supplierId");
  const items = JSON.parse(str(formData, "items") || "[]") as LineItem[];
  const notes = str(formData, "notes") || null;
  if (!supplierId || items.length === 0) redirect("/purchases/new");

  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const count = await db.purchaseOrder.count();

  await db.purchaseOrder.create({
    data: {
      number: nextNumber("PO", count),
      supplierId,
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
  revalidatePath("/purchases");
  redirect("/purchases");
}

export async function updatePurchaseStatus(formData: FormData) {
  await guard("purchases");
  const id = str(formData, "id");
  const status = str(formData, "status");
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!po) return;

  if (status === "Received" && po.status !== "Received") {
    // Sequential (see createOrder note about PGlite transactions).
    for (const it of po.items) {
      await db.product.update({
        where: { id: it.productId },
        data: { stock: { increment: it.qty } },
      });
    }
    await db.purchaseOrder.update({ where: { id }, data: { status } });
  } else {
    await db.purchaseOrder.update({ where: { id }, data: { status } });
  }
  revalidatePath("/purchases");
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
}

export async function deletePurchase(formData: FormData) {
  await guard("purchases");
  const id = str(formData, "id");
  await db.purchaseOrder.delete({ where: { id } });
  revalidatePath("/purchases");
}

/* ---------------------------------- Finance ------------------------------ */

export async function recordPayment(formData: FormData) {
  await guard("finance");
  const invoiceId = str(formData, "invoiceId");
  const amount = num(formData, "amount");
  const inv = await db.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv || amount <= 0) return;
  const paid = Math.min(inv.amount, inv.paidAmount + amount);
  const status = paid >= inv.amount ? "Paid" : "Partial";
  await db.invoice.update({
    where: { id: invoiceId },
    data: { paidAmount: paid, status },
  });
  revalidatePath("/finance");
  revalidatePath("/sales");
  revalidatePath("/dashboard");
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
  revalidatePath("/dashboard");
}
