import Link from "next/link";
import { Plus, Eye } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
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
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SalesPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard"); }
  const orders = await db.order.findMany({
    include: { customer: true, _count: { select: { items: true } } },
    orderBy: { date: "desc" },
  });

  const totalSales = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((s, o) => s + o.total, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title="Sales Orders"
        subtitle={`${orders.length} orders · ${formatCurrency(totalSales)} total sales`}
        action={
          <NewButton href="/sales/new">
            <Plus size={16} /> New sales order
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Order #</Th>
              <Th>Customer</Th>
              <Th>Date</Th>
              <Th>Items</Th>
              <Th>Status</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">View</Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-canvas/60">
                <Td>
                  <Link
                    href={`/sales/${o.id}`}
                    className="font-semibold text-brand-blue hover:underline"
                  >
                    {o.number}
                  </Link>
                </Td>
                <Td>{o.customer.name}</Td>
                <Td className="text-ink-500">{formatDate(o.date)}</Td>
                <Td>{o._count.items}</Td>
                <Td>
                  <StatusBadge status={o.status} />
                </Td>
                <Td className="text-right font-bold">{formatCurrency(o.total)}</Td>
                <Td className="text-right">
                  <Link
                    href={`/sales/${o.id}`}
                    className="inline-flex w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 items-center justify-center text-ink-600"
                    title="View order"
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
            title="No sales orders yet"
            description="Create your first sales order to start selling."
            action={
              <NewButton href="/sales/new">
                <Plus size={16} /> New sales order
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
