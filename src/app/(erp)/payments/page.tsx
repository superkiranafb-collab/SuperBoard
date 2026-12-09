import Link from "next/link";
import { Plus, Banknote } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const _session = await getSession();
  if (!_session) redirect("/login");
  const paymentActor = await db.user.findUnique({where:{id:_session.id}});
  if (!paymentActor?.active || !["Admin","Manager","Accounts"].includes(paymentActor.role)) redirect("/dashboard");

  const payments = await db.payment.findMany({
    include: {
      invoice: {
        select: {
          id: true,
          number: true,
          customer: { select: { name: true, shopName: true } },
        },
      },
    },
    orderBy: { date: "desc" },
  });

  const today = new Date().toISOString().slice(0, 10);
  const todayTotal = payments
    .filter((p) => p.date.toISOString().slice(0, 10) === today)
    .reduce((s, p) => s + p.amount, 0);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const monthTotal = payments.filter((p) => p.date >= monthStart).reduce((s, p) => s + p.amount, 0);
  const allTime = payments.reduce((s, p) => s + p.amount, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Payments"
        subtitle={`${payments.length} payments · ${formatCurrency(allTime)} collected all-time`}
        action={
          <NewButton href="/payments/new">
            <Plus size={16} /> Add Payment
          </NewButton>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard label="Collected today" value={formatCurrency(todayTotal)} tone="emerald" icon={Banknote} />
        <StatCard label="Collected this month" value={formatCurrency(monthTotal)} tone="blue" icon={Banknote} />
        <StatCard label="All-time collected" value={formatCurrency(allTime)} tone="indigo" icon={Banknote} />
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-bold text-ink-900">Payment register</h2>
          <CsvButton
            filename="payments.csv"
            rows={payments.map((p) => ({
              Number: p.number,
              Invoice: p.invoice.number,
              Customer: p.invoice.customer.shopName || p.invoice.customer.name,
              Date: formatDate(p.date),
              Method: p.method,
              Reference: p.reference || "",
              Amount: Math.round(p.amount),
            }))}
          />
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Number</Th>
              <Th>Invoice</Th>
              <Th>Customer</Th>
              <Th>Date</Th>
              <Th>Method</Th>
              <Th>Reference</Th>
              <Th>Amount</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-canvas/60">
                <Td className="font-mono text-[12px] font-bold">{p.number}</Td>
                <Td>
                  <Link href={`/invoices/${p.invoice.id}`} className="font-mono text-[12px] font-bold text-brand-emerald hover:underline">
                    {p.invoice.number}
                  </Link>
                </Td>
                <Td className="font-semibold">{p.invoice.customer.shopName || p.invoice.customer.name}</Td>
                <Td className="text-ink-500">{formatDate(p.date)}</Td>
                <Td>{p.method}</Td>
                <Td className="text-ink-500">{p.reference || "—"}</Td>
                <Td className="font-bold">{formatCurrency(p.amount)}</Td>
                <Td className="text-right">
                  <div className="flex justify-end">
                    <span className="text-xs text-ink-400" title="Posted receipts require an audited reversal, not deletion">Posted · protected</span>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {payments.length === 0 && (
          <EmptyState
            title="No payments recorded yet"
            description="Record a payment against any unpaid invoice and it will appear in this register."
            action={
              <NewButton href="/payments/new">
                <Plus size={16} /> Add Payment
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
