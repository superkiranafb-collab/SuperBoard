import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import SalesDocForm from "@/components/SalesDocForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { orderId } = await searchParams;

  const [customers, products, orders, linkOrder] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, shopName: true, name: true } }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, salePrice: true, unit: true } }),
    db.order.findMany({
      where: { status: { not: "Cancelled" } },
      orderBy: { date: "desc" },
      take: 100,
      select: { id: true, number: true },
    }),
    orderId
      ? db.order.findUnique({
          where: { id: orderId },
          include: { items: true },
        })
      : Promise.resolve(null),
  ]);

  const initialLines = linkOrder
    ? linkOrder.items.map((it) => ({ productId: it.productId, qty: it.qty, price: it.price }))
    : undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Add Sales Return"
        subtitle={linkOrder ? `Pre-filled from ${linkOrder.number} — record only actual returned quantities` : "Select the original sales order to create a traceable return; stock is restored after receipt"}
        action={
          <Link href="/returns" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to returns
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <SalesDocForm
          mode="return"
          customers={customers.map((c) => ({ id: c.id, name: c.shopName || c.name }))}
          products={products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: p.salePrice, unit: p.unit }))}
          orders={orders}
          initialLines={initialLines}
          defaultOrderId={linkOrder?.id}
        />
      </Card>
    </div>
  );
}
