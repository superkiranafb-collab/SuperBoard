import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import OrderForm from "@/components/OrderForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard"); }
  const [customers, products, salesmen, orderCount] = await Promise.all([
    db.customer.findMany({ where:{active:true},orderBy: { name: "asc" } }),
    db.product.findMany({ where:{active:true},orderBy: { name: "asc" } }),
    db.employee.findMany({
      where: { status: "Active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, department: true },
    }),
    db.order.count(),
  ]);
  const nextNumber = `SO-${new Date().getFullYear()}-${String(orderCount + 1).padStart(4, "0")}`;

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title="New sales order"
        subtitle="Stock is deducted automatically when the order is created"
        action={
          <Link href="/sales" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to sales
          </Link>
        }
      />

      <Card className="p-6">
        {products.length === 0 ? (
          <p className="text-sm text-ink-500">Add at least one active product before creating an order.</p>
        ) : (
          <OrderForm
            mode="sale"
            parties={customers.map((c) => ({ id: c.id, name: c.shopName ? `${c.shopName} — ${c.name}` : c.name }))}
            salesmen={salesmen}
            nextNumber={nextNumber}
            products={products.map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              stock: p.stock,
              price: p.salePrice,
              unit: p.unit,
            }))}
          />
        )}
      </Card>
    </div>
  );
}
