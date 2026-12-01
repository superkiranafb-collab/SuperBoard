import Link from "next/link";
import { Plus, Undo2 } from "lucide-react";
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
import CsvButton from "@/components/CsvButton";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ReturnsPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const returns = await db.salesReturn.findMany({
    include: {
      customer: { select: { id: true, name: true, shopName: true } },
      order: { select: { id: true, number: true } },
      items: true,
    },
    orderBy: { date: "desc" },
  });
  const open = returns.filter((r) => r.status === "Requested").length;
  const value = returns.filter((r) => r.status !== "Rejected").reduce((s, r) => s + r.total, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Sales Returns"
        subtitle={`${returns.length} returns · ${open} pending receipt · ${formatCurrency(value)} returned value`}
        action={
          <NewButton href="/returns/new">
            <Plus size={16} /> Add Return
          </NewButton>
        }
      />

      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-bold text-ink-900">All returns</h2>
          <CsvButton
            filename="sales-returns.csv"
            rows={returns.map((r) => ({
              Number: r.number,
              Customer: r.customer.shopName || r.customer.name,
              Order: r.order?.number || "",
              Reason: r.reason || "",
              Date: formatDate(r.date),
              Total: Math.round(r.total),
              Status: r.status,
              Restocked: r.restockedAt ? formatDate(r.restockedAt) : "No",
            }))}
          />
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Number</Th>
              <Th>Customer</Th>
              <Th>Order</Th>
              <Th>Reason</Th>
              <Th>Date</Th>
              <Th>Amount</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {returns.map((r) => (
              <tr key={r.id} className="hover:bg-canvas/60">
                <Td className="font-mono font-bold text-[13px]">{r.number}</Td>
                <Td className="font-semibold">{r.customer.shopName || r.customer.name}</Td>
                <Td className="text-ink-500">{r.order?.number || "—"}</Td>
                <Td className="text-ink-500">{r.reason || "—"}</Td>
                <Td className="text-ink-500">{formatDate(r.date)}</Td>
                <Td className="font-bold">{formatCurrency(r.total)}</Td>
                <Td><StatusBadge status={r.status} /></Td>
                <Td className="text-right">
                  <Link href={`/returns/${r.id}`} className="text-[12px] font-bold text-brand-emerald hover:underline">
                    Open →
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {returns.length === 0 && (
          <EmptyState
            title="No sales returns yet"
            description="Record goods coming back — mark Received to restock inventory automatically."
            action={
              <NewButton href="/returns/new">
                <Plus size={16} /> Add Return
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
