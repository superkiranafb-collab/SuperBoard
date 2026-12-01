import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import OrderForm from "@/components/OrderForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard"); }
  const [suppliers, products] = await Promise.all([
    db.supplier.findMany({ orderBy: { name: "asc" } }),
    db.product.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Procurement"
        title="New purchase order"
        subtitle="Mark it as Received later to add stock to inventory"
        action={
          <Link href="/purchases" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to purchases
          </Link>
        }
      />

      <Card className="p-6">
        {suppliers.length === 0 || products.length === 0 ? (
          <p className="text-sm text-ink-500">
            Add at least one supplier and one product before creating a purchase order.
          </p>
        ) : (
          <OrderForm
            mode="purchase"
            parties={suppliers.map((s) => ({ id: s.id, name: s.name }))}
            products={products.map((p) => ({
              id: p.id,
              name: p.name,
              sku: p.sku,
              stock: p.stock,
              price: p.costPrice,
            }))}
          />
        )}
      </Card>
    </div>
  );
}
