import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import ChallanForm from "@/components/ChallanForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewChallanPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { orderId } = await searchParams;

  const [customers, products, orders, linkOrder] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, shopName: true, name: true } }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, unit: true } }),
    db.order.findMany({
      where: { status: { not: "Cancelled" } },
      orderBy: { date: "desc" },
      take: 100,
      select: { id: true, number: true },
    }),
    orderId
      ? db.order.findUnique({
          where: { id: orderId },
          include: {
            items: { include: { product: { select: { id: true, unit: true } } } },
          },
        })
      : Promise.resolve(null),
  ]);

  const initialLines = linkOrder
    ? linkOrder.items.map((it) => ({ productId: it.productId, qty: it.qty, unit: it.product.unit }))
    : undefined;

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Add Delivery Challan"
        subtitle={linkOrder ? `Pre-filled from ${linkOrder.number} — adjust quantities for partial dispatch` : "Dispatch note issued when goods leave the warehouse"}
        action={
          <Link href="/challans" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to challans
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <ChallanForm
          customers={customers.map((c) => ({ id: c.id, name: c.shopName || c.name }))}
          products={products}
          orders={orders}
          initialLines={initialLines}
          defaultOrderId={linkOrder?.id}
          defaultCustomerId={linkOrder?.customerId}
        />
      </Card>
    </div>
  );
}
