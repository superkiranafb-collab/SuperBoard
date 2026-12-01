import Link from "next/link";
import { Plus, Receipt } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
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

export default async function InvoicesPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const invoices = await db.invoice.findMany({
    include: {
      customer: { select: { id: true, name: true, shopName: true } },
      order: { select: { id: true, number: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const outstanding = invoices.reduce((s, i) => s + (i.amount - i.paidAmount), 0);
  const collected = invoices.reduce((s, i) => s + i.paidAmount, 0);
  const overdue = invoices.filter((i) => i.status !== "Paid" && i.dueDate.getTime() < Date.now());

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Invoices"
        subtitle={`${invoices.length} invoices · ${formatCurrency(outstanding)} outstanding · ${overdue.length} overdue`}
        action={
          <NewButton href="/invoices/new">
            <Plus size={16} /> Add Invoice
          </NewButton>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard label="Outstanding" value={formatCurrency(outstanding)} sub={`${invoices.filter((i) => i.status !== "Paid").length} unpaid`} tone="amber" icon={Receipt} />
        <StatCard label="Collected" value={formatCurrency(collected)} tone="emerald" icon={Receipt} />
        <StatCard label="Overdue" value={String(overdue.length)} sub="past due date" tone={overdue.length > 0 ? "rose" : "green"} icon={Receipt} />
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-bold text-ink-900">All invoices</h2>
          <CsvButton
            filename="invoices.csv"
            rows={invoices.map((i) => ({
              Number: i.number,
              Customer: i.customer.shopName || i.customer.name,
              Order: i.order?.number || "Manual",
              Amount: Math.round(i.amount),
              Paid: Math.round(i.paidAmount),
              Status: i.status,
              DueDate: formatDate(i.dueDate),
            }))}
          />
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Invoice</Th>
              <Th>Customer</Th>
              <Th>Source</Th>
              <Th>Due</Th>
              <Th>Amount</Th>
              <Th>Balance</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => {
              const balance = inv.amount - inv.paidAmount;
              const isOverdue = inv.status !== "Paid" && inv.dueDate.getTime() < Date.now();
              return (
                <tr key={inv.id} className="hover:bg-canvas/60">
                  <Td className="font-mono font-bold text-[13px]">{inv.number}</Td>
                  <Td className="font-semibold">{inv.customer.shopName || inv.customer.name}</Td>
                  <Td>
                    {inv.order ? (
                      <Link href={`/sales/${inv.order.id}`} className="text-brand-emerald font-bold hover:underline">{inv.order.number}</Link>
                    ) : (
                      <span className="text-ink-400 text-xs font-bold uppercase">Manual</span>
                    )}
                  </Td>
                  <Td className={isOverdue ? "text-pastel-red-ink font-bold" : "text-ink-500"}>{formatDate(inv.dueDate)}</Td>
                  <Td>{formatCurrency(inv.amount)}</Td>
                  <Td className="font-semibold">{formatCurrency(balance)}</Td>
                  <Td><StatusBadge status={inv.status} /></Td>
                  <Td className="text-right">
                    <Link href={`/invoices/${inv.id}`} className="text-[12px] font-bold text-brand-emerald hover:underline">
                      Open →
                    </Link>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        {invoices.length === 0 && (
          <EmptyState
            title="No invoices yet"
            description="Invoices are generated automatically when an order is placed, or create a manual one."
            action={
              <NewButton href="/invoices/new">
                <Plus size={16} /> Add Invoice
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
