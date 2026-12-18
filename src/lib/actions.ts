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
import { indiaDateKey, indiaTimeValue } from "@/lib/attendance-reminders";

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
  const session=await getSession();if(!session)redirect('/login');await guard('inventory');const data=await productDataFromForm(formData);if(!data.name||!data.sku)throw new Error('Product name and SKU are required.');
  const {createNativeProduct}=await import('@/lib/golden-grain/native-inventory');await createNativeProduct({...data,requestId:str(formData,'requestId')},session.id);revalidatePath('/inventory');revalidatePath('/dashboard');redirect('/inventory');
}

export async function updateProduct(formData: FormData) {
  await guard("inventory");
  const id = str(formData, "id");
  const data = await productDataFromForm(formData);
  if (!data.name || !data.sku || data.costPrice<0 || data.salePrice<0) {
    throw new Error("Product name/SKU are required and prices cannot be negative.");
  }
  const {stock:_unchangedStock,...masterData}=data;
  await db.product.update({ where: { id }, data: masterData });
  revalidatePath("/inventory");
  revalidatePath("/dashboard");
  redirect("/inventory");
}

export async function deleteProduct(formData: FormData) {
  await guard('inventory');const id=str(formData,'id');const changed=await db.product.updateMany({where:{id,active:true},data:{active:false}});if(!changed.count)throw new Error('Product already archived or missing.');revalidatePath('/inventory');revalidatePath('/dashboard');
}
export async function adjustInventory(formData: FormData) {
 const session=await getSession();if(!session)redirect('/login');await guard('inventory');const {adjustNativeInventory}=await import('@/lib/golden-grain/native-inventory');await adjustNativeInventory({requestId:str(formData,'requestId'),productId:str(formData,'productId'),delta:Number(str(formData,'delta')),reason:str(formData,'reason'),note:str(formData,'note')},session.id);revalidatePath('/inventory');revalidatePath('/dashboard');revalidatePath('/reports');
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

export async function markOwnAttendancePresent(
  _previousState: { ok: boolean; error?: string },
  _formData: FormData,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, error: "Your session expired. Sign in again, then mark attendance." };

    const dateKey = indiaDateKey();
    const date = attendanceDate(dateKey);
    if (!date) return { ok: false, error: "Could not determine today's attendance date. Please try again." };

    const matches = await db.employee.findMany({
      where: {
        email: { equals: session.email, mode: "insensitive" },
        active: true,
        status: "Active",
      },
      select: { id: true },
      take: 2,
    });
    if (matches.length !== 1) {
      return { ok: false, error: "Your login email must match one active employee record. Please ask your manager to update your employee profile or mark attendance in the register." };
    }

    const employeeId = matches[0].id;
    const existing = await db.attendance.findUnique({
      where: { employeeId_date: { employeeId, date } },
      select: { id: true },
    });
    if (!existing) {
      try {
        await db.attendance.create({
          data: { employeeId, date, status: "Present", checkIn: indiaTimeValue() },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
      }
    }

    revalidatePath("/attendance");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    console.error("Unable to mark own attendance", error);
    return { ok: false, error: "We couldn't save attendance just now. Check your connection and try again." };
  }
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
  const session=await getSession();if(!session)redirect("/login");const requestId=str(formData,"requestId");let customerId=str(formData,"customerId");
  if(str(formData,"customerMode")==="new"){
    const {createSaleCustomer}=await import("@/lib/golden-grain/sale-customer");customerId=await createSaleCustomer({requestId,name:str(formData,"newCustomerName"),shopName:str(formData,"newCustomerShop"),phone:str(formData,"newCustomerPhone"),email:str(formData,"newCustomerEmail"),address:str(formData,"newCustomerAddress"),city:str(formData,"newCustomerCity"),state:str(formData,"newCustomerState"),gstin:str(formData,"newCustomerGstin")},session.id);revalidatePath("/customers");
  }
  const {createNativeSale}=await import("@/lib/golden-grain/native-sale");
  const {orderId}=await createNativeSale({requestId,customerId,salesmanId:str(formData,"salesmanId")||null,date:str(formData,"orderDate"),expectedDelivery:str(formData,"expectedDelivery")||null,status:str(formData,"status"),discount:num(formData,"discount"),tax:str(formData,"tax")===""?NaN:Number(formData.get("tax")),taxMode:str(formData,"taxMode"),paid:str(formData,"receivedAmount")===""?NaN:Number(formData.get("receivedAmount")),method:str(formData,"paymentMethod"),notes:str(formData,"notes"),items:JSON.parse(str(formData,"items")||"[]")},session.id);
  for(const path of ["/sales","/invoices","/payments","/inventory","/dashboard","/finance","/golden-grain","/customers"])revalidatePath(path);
  redirect("/sales/"+orderId);
}

export async function updateOrderStatus(formData: FormData) {
 const session=await getSession();if(!session)redirect('/login');await guard('sales');const id=str(formData,'id'),status=str(formData,'status');const lifecycle=await import('@/lib/golden-grain/native-sales-lifecycle');
 if(status==='Cancelled')await lifecycle.cancelNativeOrder(id,session.id);else await lifecycle.advanceNativeOrderStatus(id,status,session.id);
 for(const path of ['/sales','/inventory','/dashboard',`/sales/${id}`,'/invoices','/delivery-challans'])revalidatePath(path);
}
export async function deleteOrder(_formData: FormData) { await guard('sales');throw new Error('Sales orders are permanent audit records; cancel through the audited stock and delivery workflow instead.'); }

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
  const session=await getSession();if(!session)redirect("/login");
  const {createNativePurchase}=await import("@/lib/golden-grain/native-purchase");
  const keys=["notes","supplierPoNo","billNumber","billTime","stateOfSupply","ewayBillNo","transportName","vehicleNo","deliveryLocation","termsTitle","terms","referenceNo","dueDate","supplierPoDate","deliveryDate","reverseCharge","copies","paymentTerms","paymentType"];
  const details=Object.fromEntries(keys.map(k=>[k,str(formData,k)]));
  const purchase=await createNativePurchase({requestId:str(formData,"requestId"),supplierId:str(formData,"supplierId"),billDate:str(formData,"billDate"),discountPct:Number(str(formData,"discountPct")),items:JSON.parse(str(formData,"items")||"[]"),details},session.id);
  for(const path of ["/purchases","/finance","/dashboard","/golden-grain"])revalidatePath(path);
  redirect(`/purchases/${purchase.id}`);
}

export async function updatePurchaseStatus(formData: FormData) {
  const session=await getSession();if(!session)redirect("/login");
  const {purchaseActor,receiveNativePurchase}=await import("@/lib/golden-grain/native-purchase");
  await purchaseActor(session.id);
  const id=str(formData,"id"),status=str(formData,"status");
  if(status==="Received")await receiveNativePurchase(id,session.id);
  else if(status==="Cancelled"){
    const changed=await db.$executeRaw(Prisma.sql`UPDATE "PurchaseOrder" p SET status='Cancelled',"updatedAt"=NOW() WHERE p.id=${id} AND p.status='Ordered' AND p."paidAmount"=0 AND NOT EXISTS(SELECT 1 FROM "PurchasePayment" WHERE "purchaseId"=p.id) AND NOT EXISTS(SELECT 1 FROM "LedgerEvent" WHERE "linkedPurchaseId"=p.id)`);
    if(!changed)throw new Error("Only unpaid, unreceived native purchases may be cancelled");
  }else throw new Error("Invalid purchase status");
  for(const path of ["/purchases","/inventory","/dashboard","/finance","/golden-grain",`/purchases/${id}`])revalidatePath(path);
}

export async function recordSupplierPayment(formData: FormData) {
  const session=await getSession();if(!session)redirect("/login");
  const {createNativeSupplierPayment}=await import("@/lib/golden-grain/native-supplier-payment");
  const payment=await createNativeSupplierPayment({requestId:str(formData,"requestId"),purchaseId:str(formData,"purchaseId"),amount:Number(str(formData,"amount")),method:str(formData,"method"),reference:str(formData,"reference"),notes:str(formData,"notes"),date:str(formData,"date")},session.id);
  for(const path of ["/purchases","/finance","/reports","/dashboard","/golden-grain",`/purchases/${payment.purchaseId}`])revalidatePath(path);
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
  const payment = await applyPayment(formData);
  revalidatePaymentViews(payment.invoiceId);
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
 const session=await getSession();if(!session)redirect('/login');await guard('sales');const id=str(formData,'id');const {convertNativeDocument}=await import('@/lib/golden-grain/native-document-conversion');const orderId=await convertNativeDocument('proforma',id,session.id);for(const p of ['/proforma','/sales','/invoices','/inventory','/dashboard','/finance'])revalidatePath(p);redirect(`/sales/${orderId}`);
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
  const session = await getSession();
  if (!session) throw new Error("Sign in required");
  const actor = await db.user.findUnique({where:{id:session.id}});
  if (!actor?.active || !["Admin","Manager","Accounts"].includes(actor.role)) throw new Error("Invoice deletion is restricted");
  const id = str(formData, "id");
  const removed = await db.$executeRaw(Prisma.sql`DELETE FROM "Invoice" i WHERE i.id=${id} AND i."paidAmount"=0 AND i."orderId" IS NULL AND i.status='Unpaid' AND NOT EXISTS(SELECT 1 FROM "Payment" p WHERE p."invoiceId"=i.id)`);
  if (!removed) throw new Error("Only unpaid manual invoices without payments can be deleted");
  revalidatePath("/invoices");
  revalidatePath("/finance");
  redirect("/invoices");
}

/* -------------------------------- Payments ------------------------------- */

async function applyPayment(formData: FormData) {
  const session = await getSession();
  if (!session) throw new Error("Sign in before recording payments");
  const { createNativePayment } = await import("@/lib/golden-grain/native-payment");
  const date = str(formData, "date") || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return createNativePayment({requestId:str(formData,"requestId"),invoiceId:str(formData,"invoiceId"),amount:Number(str(formData,"amount")),method:str(formData,"method"),reference:str(formData,"reference"),notes:str(formData,"notes"),date},session.id);
}

export async function createPayment(formData: FormData) {
  const payment = await applyPayment(formData);
  revalidatePaymentViews(payment.invoiceId);
  redirect(`/invoices/${payment.invoiceId}`);
}

function revalidatePaymentViews(invoiceId: string) {
  for (const path of ["/payments","/invoices","/finance","/sales","/dashboard","/golden-grain"]) revalidatePath(path);
  revalidatePath(`/invoices/${invoiceId}`);
  revalidatePath("/sales", "layout");
}

export async function reversePayment(formData: FormData) {
 const session=await getSession();if(!session)throw new Error('Sign in required');const {reverseNativePayment}=await import('@/lib/golden-grain/native-payment-reversal');const p=await reverseNativePayment({requestId:str(formData,'requestId'),paymentId:str(formData,'paymentId'),amount:Number(str(formData,'amount')),reason:str(formData,'reason'),date:str(formData,'date')||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})},session.id);revalidatePaymentViews(p.invoiceId);redirect(`/invoices/${p.invoiceId}`);
}

export async function deletePayment(_formData: FormData) {
  throw new Error("Posted payments cannot be deleted. An audited reversal workflow is required; no records were changed.");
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
 const session=await getSession();if(!session)redirect('/login');await guard('sales');const orderId=str(formData,'orderId'),reason=str(formData,'reason')||null,notes=str(formData,'notes')||null,date=parseDateOrNull(str(formData,'date'))||new Date();let raw:unknown;try{raw=JSON.parse(str(formData,'items')||'[]')}catch{throw new Error('Invalid return lines')};if(!orderId||!Array.isArray(raw)||!raw.length||raw.length>100)throw new Error('Select the original sales order and at least one returned item');
 const order=await db.order.findUnique({where:{id:orderId},include:{items:true,salesReturns:{where:{status:{in:['Requested','Received']}},include:{items:true}}}});if(!order||order.status==='Cancelled')throw new Error('Original active sales order required');const requested=new Map<string,number>();for(const line of raw){if(!line||typeof line!=='object')throw new Error('Invalid return item');const x=line as Record<string,unknown>;if(typeof x.productId!=='string'||!Number.isSafeInteger(x.qty)||Number(x.qty)<=0||requested.has(x.productId))throw new Error('Return lines require unique products and positive whole quantities');requested.set(x.productId,Number(x.qty));}
 const lines=[...requested].map(([productId,qty])=>{const sold=order.items.find(i=>i.productId===productId);if(!sold)throw new Error('Product was not sold on the selected order');const pending=order.salesReturns.filter(r=>r.status==='Requested').flatMap(r=>r.items).filter(i=>i.productId===productId).reduce((sum,i)=>sum+i.qty,0);const received=order.salesReturns.filter(r=>r.status==='Received'&&r.restockedAt).flatMap(r=>r.items).filter(i=>i.productId===productId).reduce((sum,i)=>sum+i.qty,0);if(qty+pending+received>order.items.filter(i=>i.productId===productId).reduce((sum,i)=>sum+i.qty,0))throw new Error('Return quantity exceeds remaining sold quantity');const price=sold.total/sold.qty;const amount=Math.round((price*qty+Number.EPSILON)*100)/100;return {productId,qty,price,total:amount};});const subtotal=Math.round((lines.reduce((sum,i)=>sum+i.total,0)+Number.EPSILON)*100)/100;const tax=Math.round((subtotal*(order.subtotal>0?order.tax/order.subtotal:0)+Number.EPSILON)*100)/100;const total=subtotal+tax;const count=await db.salesReturn.count();const ret=await db.salesReturn.create({data:{number:nextNumber('SR',count),orderId,customerId:order.customerId,date,reason,notes,subtotal,tax,total,items:{create:lines}}});revalidatePath('/returns');redirect(`/returns/${ret.id}`);
}

export async function setReturnStatus(formData: FormData) {
 const session=await getSession();if(!session)redirect('/login');await guard('sales');const id=str(formData,'id'),status=str(formData,'status');const lifecycle=await import('@/lib/golden-grain/native-sales-lifecycle');
 if(status==='Received')await lifecycle.receiveNativeSalesReturn(id,session.id);else if(status==='Rejected')await lifecycle.rejectNativeSalesReturn(id,session.id);else throw new Error('Refund requires a separately audited customer payment reversal; status cannot be manually marked Refunded');
 for(const p of ['/returns','/inventory','/dashboard',`/returns/${id}`])revalidatePath(p);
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
