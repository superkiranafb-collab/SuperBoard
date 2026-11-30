import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

function monthsAgo(n: number, day = 5) {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  d.setDate(day);
  return d;
}

async function main() {
  // Safety: never wipe a non-localhost database unless explicitly allowed.
  const url = process.env.DATABASE_URL || "";
  const isLocal = /localhost|127\.0\.0\.1/.test(url);
  if (!isLocal && process.env.ALLOW_DEMO_SEED !== "1") {
    console.error(
      "Refusing to seed: DATABASE_URL is not local. This script DELETES ALL DATA.\n" +
      "Run with ALLOW_DEMO_SEED=1 if you really want the demo data (NOT for production)."
    );
    process.exit(1);
  }
  console.log("Seeding TajNova ERP…");

  // Clean slate (dev only)
  await db.invoice.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.purchaseItem.deleteMany();
  await db.purchaseOrder.deleteMany();
  await db.expense.deleteMany();
  await db.employee.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  await db.customer.deleteMany();
  await db.supplier.deleteMany();
  await db.setting.deleteMany();
  await db.user.deleteMany();

  // Users
  const hash = (p: string) => bcrypt.hash(p, 10);
  await db.user.createMany({
    data: [
      { name: "Admin User", email: "admin@tajnova.com", password: await hash("admin123"), role: "Admin" },
      { name: "Rahul Patel", email: "manager@tajnova.com", password: await hash("manager123"), role: "Manager" },
      { name: "Sneha Desai", email: "staff@tajnova.com", password: await hash("staff123"), role: "Staff" },
    ],
  });

  // Categories
  const cats = await db.category.createManyAndReturn({
    data: [
      { name: "Electronics", description: "Gadgets & devices" },
      { name: "Garments", description: "Clothing & textiles" },
      { name: "Furniture", description: "Home & office furniture" },
      { name: "FMCG", description: "Fast-moving consumer goods" },
      { name: "Machinery", description: "Industrial equipment" },
    ],
  });
  const cat = (name: string) => cats.find((c) => c.name === name)!;

  // Products
  const products = await db.product.createManyAndReturn({
    data: [
      { sku: "EL-001", name: "Wireless Mouse Pro", categoryId: cat("Electronics").id, stock: 120, reorderLevel: 20, costPrice: 450, salePrice: 799, unit: "pcs" },
      { sku: "EL-002", name: "Mechanical Keyboard K87", categoryId: cat("Electronics").id, stock: 45, reorderLevel: 15, costPrice: 2200, salePrice: 3499, unit: "pcs" },
      { sku: "EL-003", name: "USB-C Hub 7-in-1", categoryId: cat("Electronics").id, stock: 8, reorderLevel: 25, costPrice: 1100, salePrice: 1899, unit: "pcs" },
      { sku: "EL-004", name: "Bluetooth Speaker Mini", categoryId: cat("Electronics").id, stock: 60, reorderLevel: 20, costPrice: 1300, salePrice: 2199, unit: "pcs" },
      { sku: "GA-001", name: "Cotton Kurta (M)", categoryId: cat("Garments").id, stock: 200, reorderLevel: 50, costPrice: 550, salePrice: 999, unit: "pcs" },
      { sku: "GA-002", name: "Denim Jeans 32", categoryId: cat("Garments").id, stock: 150, reorderLevel: 40, costPrice: 800, salePrice: 1499, unit: "pcs" },
      { sku: "GA-003", name: "Winter Jacket L", categoryId: cat("Garments").id, stock: 12, reorderLevel: 20, costPrice: 1400, salePrice: 2599, unit: "pcs" },
      { sku: "FU-001", name: "Ergonomic Office Chair", categoryId: cat("Furniture").id, stock: 25, reorderLevel: 10, costPrice: 6500, salePrice: 10999, unit: "pcs" },
      { sku: "FU-002", name: "Study Table Wooden", categoryId: cat("Furniture").id, stock: 18, reorderLevel: 8, costPrice: 4200, salePrice: 7499, unit: "pcs" },
      { sku: "FM-001", name: "Basmati Rice 5kg", categoryId: cat("FMCG").id, stock: 400, reorderLevel: 100, costPrice: 380, salePrice: 549, unit: "bag" },
      { sku: "FM-002", name: "Cold-Pressed Oil 1L", categoryId: cat("FMCG").id, stock: 300, reorderLevel: 80, costPrice: 260, salePrice: 399, unit: "bottle" },
      { sku: "FM-003", name: "Masala Combo Pack", categoryId: cat("FMCG").id, stock: 90, reorderLevel: 30, costPrice: 180, salePrice: 299, unit: "pack" },
      { sku: "MA-001", name: "Mini Lathe Machine", categoryId: cat("Machinery").id, stock: 4, reorderLevel: 2, costPrice: 85000, salePrice: 125000, unit: "unit" },
      { sku: "MA-002", name: "Air Compressor 2HP", categoryId: cat("Machinery").id, stock: 7, reorderLevel: 3, costPrice: 18500, salePrice: 26999, unit: "unit" },
      { sku: "EL-005", name: "Smart Watch Fit X", categoryId: cat("Electronics").id, stock: 35, reorderLevel: 15, costPrice: 2400, salePrice: 3999, unit: "pcs" },
      { sku: "GA-004", name: "Silk Saree Premium", categoryId: cat("Garments").id, stock: 22, reorderLevel: 10, costPrice: 3200, salePrice: 5999, unit: "pcs" },
      { sku: "FU-003", name: "Bookshelf 5-Tier", categoryId: cat("Furniture").id, stock: 14, reorderLevel: 6, costPrice: 3800, salePrice: 6499, unit: "pcs" },
      { sku: "FM-004", name: "Organic Honey 500g", categoryId: cat("FMCG").id, stock: 6, reorderLevel: 20, costPrice: 320, salePrice: 549, unit: "jar" },
    ],
  });
  const prod = (sku: string) => products.find((p) => p.sku === sku)!;

  // Customers
  const customers = await db.customer.createManyAndReturn({
    data: [
      { name: "Shree Traders", email: "orders@shreetraders.in", phone: "+91 98765 43210", city: "Vadodara", address: "14, Station Road, Vadodara, Gujarat 390001", gstin: "24ABCDE1234F1Z5" },
      { name: "City Mart Retail", email: "purchase@citymart.com", phone: "+91 98250 11223", city: "Ahmedabad", address: "B-22, CG Road, Ahmedabad 380009", gstin: "24FGHIJ5678K2Z3" },
      { name: "Anand Electronics", email: "anand@anandelec.in", phone: "+91 98980 33445", city: "Surat", address: "Shop 7, Textile Market, Surat 395002", gstin: "24KLMNO9012P4Z6" },
      { name: "Royal Garments", email: "royal@gmail.com", phone: "+91 99790 55667", city: "Vadodara", address: "3, Alkapuri, Vadodara 390007", gstin: "24PQRST3456U7Z8" },
      { name: "Mehta Furniture House", email: "mehta@mehtafurniture.in", phone: "+91 94270 88990", city: "Rajkot", address: "45, MG Road, Rajkot 360001", gstin: "24UVWXY7890A1Z2" },
      { name: "FreshBite Stores", email: "hello@freshbite.in", phone: "+91 99250 66778", city: "Bharuch", address: "Station Road, Bharuch 392001", gstin: "24BCDEF2345G6Z7" },
      { name: "Kiran Industrial Supplies", email: "kiran@kis.co.in", phone: "+91 98240 99001", city: "Ankleshwar", address: "GIDC, Ankleshwar 393002", gstin: "24HIJKL6789M0Z1" },
      { name: "Patel General Store", email: "patelstore@gmail.com", phone: "+91 98985 22334", city: "Nadiad", address: "Main Bazaar, Nadiad 387001", gstin: "24NOPQR1234S5Z6" },
    ],
  });
  const cust = (name: string) => customers.find((c) => c.name === name)!;

  // Suppliers
  const suppliers = await db.supplier.createManyAndReturn({
    data: [
      { name: "TechSource Imports", email: "sales@techsource.in", phone: "+91 98110 22334", city: "Mumbai", address: "Lamington Road, Mumbai 400004", gstin: "27ABCDE1234F1Z5" },
      { name: "Surat Textile Mills", email: "orders@surattextile.com", phone: "+91 261 234 5678", city: "Surat", address: "Pandesara GIDC, Surat 394221", gstin: "24FGHIJ5678K2Z3" },
      { name: "Gujarat Wood Works", email: "info@gujaratwood.in", phone: "+91 98980 11223", city: "Vadodara", address: "Makarpura GIDC, Vadodara 390010", gstin: "24KLMNO9012P4Z6" },
      { name: "AgriFood Distributors", email: "contact@agrifood.in", phone: "+91 99250 44556", city: "Anand", address: "APMC Yard, Anand 388001", gstin: "24PQRST3456U7Z8" },
      { name: "Precision Tools Ltd", email: "sales@precisiontools.in", phone: "+91 98240 77889", city: "Pune", address: "MIDC, Pune 411019", gstin: "27UVWXY7890A1Z2" },
      { name: "National FMCG Hub", email: "orders@nationalhub.in", phone: "+91 99790 33445", city: "Ahmedabad", address: "Vatva GIDC, Ahmedabad 382445", gstin: "24BCDEF2345G6Z7" },
    ],
  });
  const supp = (name: string) => suppliers.find((s) => s.name === name)!;

  // Employees
  await db.employee.createMany({
    data: [
      { name: "Rahul Patel", email: "rahul@tajnova.com", phone: "+91 98765 10001", department: "Sales", role: "Sales Manager", salary: 65000, status: "Active", joinDate: monthsAgo(14, 3) },
      { name: "Sneha Desai", email: "sneha@tajnova.com", phone: "+91 98765 10002", department: "Accounts", role: "Accountant", salary: 48000, status: "Active", joinDate: monthsAgo(11, 8) },
      { name: "Amit Shah", email: "amit@tajnova.com", phone: "+91 98765 10003", department: "Warehouse", role: "Warehouse Lead", salary: 52000, status: "Active", joinDate: monthsAgo(20, 15) },
      { name: "Kavita Joshi", email: "kavita@tajnova.com", phone: "+91 98765 10004", department: "HR", role: "HR Executive", salary: 42000, status: "Active", joinDate: monthsAgo(8, 2) },
      { name: "Vikram Rathod", email: "vikram@tajnova.com", phone: "+91 98765 10005", department: "Sales", role: "Sales Executive", salary: 38000, status: "Active", joinDate: monthsAgo(6, 20) },
      { name: "Neha Patel", email: "neha@tajnova.com", phone: "+91 98765 10006", department: "Operations", role: "Operations Associate", salary: 40000, status: "On Leave", joinDate: monthsAgo(5, 10) },
      { name: "Sanjay Mehta", email: "sanjay@tajnova.com", phone: "+91 98765 10007", department: "Warehouse", role: "Stock Clerk", salary: 30000, status: "Active", joinDate: monthsAgo(4, 1) },
      { name: "Pooja Iyer", email: "pooja@tajnova.com", phone: "+91 98765 10008", department: "Marketing", role: "Marketing Executive", salary: 45000, status: "Active", joinDate: monthsAgo(3, 12) },
      { name: "Arjun Nair", email: "arjun@tajnova.com", phone: "+91 98765 10009", department: "IT", role: "IT Support", salary: 55000, status: "Active", joinDate: monthsAgo(9, 25) },
      { name: "Divya Rao", email: "divya@tajnova.com", phone: "+91 98765 10010", department: "Accounts", role: "Billing Executive", salary: 35000, status: "Inactive", joinDate: monthsAgo(16, 5) },
    ],
  });

  // Orders (spread over last 6 months) + invoices
  type SeedOrder = {
    customer: string;
    date: Date;
    status: string;
    items: { sku: string; qty: number }[];
    discountPct?: number;
    paidPct?: number; // 1 = fully paid, 0.5 = partial, 0 = unpaid
  };

  const seedOrders: SeedOrder[] = [
    { customer: "Shree Traders", date: monthsAgo(5, 6), status: "Delivered", items: [{ sku: "EL-001", qty: 20 }, { sku: "EL-004", qty: 10 }], paidPct: 1 },
    { customer: "City Mart Retail", date: monthsAgo(5, 18), status: "Delivered", items: [{ sku: "FM-001", qty: 100 }, { sku: "FM-002", qty: 60 }], discountPct: 5, paidPct: 1 },
    { customer: "Anand Electronics", date: monthsAgo(4, 4), status: "Delivered", items: [{ sku: "EL-002", qty: 8 }, { sku: "EL-005", qty: 12 }], paidPct: 0.5 },
    { customer: "Royal Garments", date: monthsAgo(4, 15), status: "Delivered", items: [{ sku: "GA-001", qty: 50 }, { sku: "GA-002", qty: 30 }], discountPct: 10, paidPct: 1 },
    { customer: "Mehta Furniture House", date: monthsAgo(3, 9), status: "Delivered", items: [{ sku: "FU-001", qty: 6 }, { sku: "FU-003", qty: 4 }], paidPct: 1 },
    { customer: "FreshBite Stores", date: monthsAgo(3, 22), status: "Delivered", items: [{ sku: "FM-003", qty: 80 }, { sku: "FM-001", qty: 50 }], paidPct: 0 },
    { customer: "Kiran Industrial Supplies", date: monthsAgo(2, 7), status: "Shipped", items: [{ sku: "MA-002", qty: 2 }], paidPct: 0.5 },
    { customer: "Patel General Store", date: monthsAgo(2, 19), status: "Delivered", items: [{ sku: "FM-002", qty: 40 }, { sku: "FM-003", qty: 30 }], paidPct: 1 },
    { customer: "Shree Traders", date: monthsAgo(1, 3), status: "Delivered", items: [{ sku: "EL-003", qty: 15 }, { sku: "EL-001", qty: 10 }], paidPct: 1 },
    { customer: "City Mart Retail", date: monthsAgo(1, 14), status: "Confirmed", items: [{ sku: "FM-001", qty: 120 }, { sku: "FM-004", qty: 25 }], discountPct: 5, paidPct: 0 },
    { customer: "Anand Electronics", date: monthsAgo(0, 2), status: "Pending", items: [{ sku: "EL-005", qty: 10 }, { sku: "EL-004", qty: 8 }], paidPct: 0 },
    { customer: "Royal Garments", date: monthsAgo(0, 8), status: "Pending", items: [{ sku: "GA-004", qty: 6 }, { sku: "GA-001", qty: 20 }], paidPct: 0 },
    { customer: "FreshBite Stores", date: monthsAgo(1, 27), status: "Cancelled", items: [{ sku: "FM-001", qty: 30 }], paidPct: 0 },
    { customer: "Mehta Furniture House", date: monthsAgo(0, 15), status: "Confirmed", items: [{ sku: "FU-002", qty: 5 }], paidPct: 0.5 },
  ];

  let orderSeq = 0;
  let invoiceSeq = 0;
  for (const so of seedOrders) {
    orderSeq++;
    const items = so.items.map((it) => {
      const p = prod(it.sku);
      return { productId: p.id, qty: it.qty, price: p.salePrice, total: it.qty * p.salePrice };
    });
    const subtotal = items.reduce((s, i) => s + i.total, 0);
    const discount = (subtotal * (so.discountPct || 0)) / 100;
    const tax = ((subtotal - discount) * 18) / 100;
    const total = subtotal - discount + tax;

    const order = await db.order.create({
      data: {
        number: `SO-${new Date().getFullYear()}-${String(orderSeq).padStart(4, "0")}`,
        customerId: cust(so.customer).id,
        date: so.date,
        status: so.status,
        subtotal,
        discount,
        tax,
        total,
        items: { create: items },
      },
    });

    if (so.status !== "Cancelled") {
      invoiceSeq++;
      const paidPct = so.paidPct ?? 0;
      const paidAmount = Math.round(total * paidPct);
      await db.invoice.create({
        data: {
          number: `INV-${new Date().getFullYear()}-${String(invoiceSeq).padStart(4, "0")}`,
          orderId: order.id,
          customerId: cust(so.customer).id,
          amount: total,
          paidAmount,
          status: paidPct >= 1 ? "Paid" : paidPct > 0 ? "Partial" : "Unpaid",
          dueDate: new Date(so.date.getTime() + 15 * 24 * 3600 * 1000),
          createdAt: so.date,
        },
      });
    }
  }

  // Purchases
  type SeedPO = { supplier: string; date: Date; status: string; items: { sku: string; qty: number }[] };
  const seedPOs: SeedPO[] = [
    { supplier: "TechSource Imports", date: monthsAgo(3, 10), status: "Received", items: [{ sku: "EL-001", qty: 100 }, { sku: "EL-004", qty: 50 }] },
    { supplier: "Surat Textile Mills", date: monthsAgo(2, 5), status: "Received", items: [{ sku: "GA-001", qty: 200 }, { sku: "GA-002", qty: 120 }] },
    { supplier: "AgriFood Distributors", date: monthsAgo(1, 12), status: "Received", items: [{ sku: "FM-001", qty: 300 }, { sku: "FM-002", qty: 200 }] },
    { supplier: "Precision Tools Ltd", date: monthsAgo(1, 20), status: "Ordered", items: [{ sku: "MA-002", qty: 3 }] },
    { supplier: "National FMCG Hub", date: monthsAgo(0, 5), status: "Ordered", items: [{ sku: "FM-003", qty: 150 }, { sku: "FM-004", qty: 40 }] },
    { supplier: "Gujarat Wood Works", date: monthsAgo(0, 11), status: "Ordered", items: [{ sku: "FU-001", qty: 10 }, { sku: "FU-002", qty: 8 }] },
  ];

  let poSeq = 0;
  for (const po of seedPOs) {
    poSeq++;
    const items = po.items.map((it) => {
      const p = prod(it.sku);
      return { productId: p.id, qty: it.qty, price: p.costPrice, total: it.qty * p.costPrice };
    });
    await db.purchaseOrder.create({
      data: {
        number: `PO-${new Date().getFullYear()}-${String(poSeq).padStart(4, "0")}`,
        supplierId: supp(po.supplier).id,
        date: po.date,
        status: po.status,
        total: items.reduce((s, i) => s + i.total, 0),
        items: { create: items },
      },
    });
  }

  // Expenses
  await db.expense.createMany({
    data: [
      { title: "Office rent — Vadodara", category: "Rent", amount: 45000, date: monthsAgo(1, 1) },
      { title: "Office rent — Vadodara", category: "Rent", amount: 45000, date: monthsAgo(0, 1) },
      { title: "Electricity bill", category: "Utilities", amount: 8200, date: monthsAgo(0, 12) },
      { title: "Delivery fuel & transport", category: "Transport", amount: 15600, date: monthsAgo(0, 9) },
      { title: "Packaging materials", category: "Supplies", amount: 9800, date: monthsAgo(0, 6) },
      { title: "Festival marketing campaign", category: "Marketing", amount: 25000, date: monthsAgo(1, 18) },
      { title: "Internet & phone", category: "Utilities", amount: 3400, date: monthsAgo(0, 15) },
      { title: "Staff lunch subsidy", category: "General", amount: 12000, date: monthsAgo(0, 20) },
    ],
  });

  // Settings
  await db.setting.createMany({
    data: [
      { key: "company_name", value: "TajNova Enterprises" },
      { key: "company_email", value: "hello@tajnova.in" },
      { key: "company_phone", value: "+91 98765 00000" },
      { key: "company_address", value: "Plot 42, GIDC Makarpura, Vadodara, Gujarat 390010" },
      { key: "company_gstin", value: "24ABCDE1234F1Z5" },
    ],
  });

  console.log("Seed complete ✔");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
