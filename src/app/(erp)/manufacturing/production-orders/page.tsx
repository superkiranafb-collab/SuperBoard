import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Eye } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
} from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ProductionOrdersPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const orders = await db.productionOrder.findMany({
    include: { product: true, bom: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing"
        title="Production Orders"
        subtitle={`${orders.length} order${orders.length === 1 ? "" : "s"} · Planned → Finished Goods`}
        action={
          <NewButton href="/manufacturing/production-orders/new">
            <Plus size={16} /> New production order
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Product</Th>
              <Th>BOM</Th>
              <Th>Qty</Th>
              <Th>Stage</Th>
              <Th>Work center</Th>
              <Th>Due</Th>
              <Th>Created</Th>
              <Th className="text-right">View</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-canvas/60">
                <Td>
                  <Link
                    href={`/manufacturing/production-orders/${o.id}`}
                    className="font-semibold text-brand-blue hover:underline"
                  >
                    {o.number}
                  </Link>
                </Td>
                <Td className="font-medium">{o.product.name}</Td>
                <Td className="text-ink-500">{o.bom?.code || "—"}</Td>
                <Td>{o.qty}</Td>
                <Td>
                  <StatusBadge status={o.stage} />
                </Td>
                <Td className="text-ink-500">{o.workCenter || "—"}</Td>
                <Td className="text-ink-500">{o.dueDate ? formatDate(o.dueDate) : "—"}</Td>
                <Td className="text-ink-500">{formatDate(o.createdAt)}</Td>
                <Td className="text-right">
                  <Link
                    href={`/manufacturing/production-orders/${o.id}`}
                    className="inline-flex w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 items-center justify-center text-ink-600"
                    title="Open order"
                  >
                    <Eye size={15} />
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {orders.length === 0 && (
          <EmptyState
            title="No production orders yet"
            description="Create one from an approved BOM — track materials, QC and FG receipt end-to-end."
            action={
              <NewButton href="/manufacturing/production-orders/new">
                <Plus size={16} /> Create production order
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
