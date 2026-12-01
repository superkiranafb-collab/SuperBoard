import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Eye } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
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

export const dynamic = "force-dynamic";

const QUOTE_STATUSES = ["Draft", "Sent", "Approved", "Rejected", "Converted"] as const;

export default async function QuotationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "quotations")) redirect("/dashboard");

  const { status } = await searchParams;
  const where = status ? { status } : {};

  const [quotations, counts] = await Promise.all([
    db.quotation.findMany({
      where,
      include: { customer: true, _count: { select: { items: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.quotation.groupBy({ by: ["status"], _count: true }),
  ]);
  const countBy = Object.fromEntries(counts.map((c) => [c.status, c._count]));
  const totalQuoted = quotations
    .filter((q) => q.status !== "Rejected")
    .reduce((s, q) => s + q.total, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title="Quotations"
        subtitle={`${quotations.length} ${status || "total"} · ${formatCurrency(totalQuoted)} quoted`}
        action={
          <NewButton href="/quotations/new">
            <Plus size={16} /> New quotation
          </NewButton>
        }
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <Link
          href="/quotations"
          className={`text-xs font-bold rounded-full px-3 py-1.5 transition ${!status ? "bg-brand-black text-white" : "bg-white border border-line text-ink-600 hover:text-ink-900"}`}
        >
          All
        </Link>
        {QUOTE_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/quotations?status=${s}`}
            className={`text-xs font-bold rounded-full px-3 py-1.5 transition ${status === s ? "bg-brand-black text-white" : "bg-white border border-line text-ink-600 hover:text-ink-900"}`}
          >
            {s} · {countBy[s] || 0}
          </Link>
        ))}
      </div>

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Quotation #</Th>
              <Th>Customer</Th>
              <Th>Date</Th>
              <Th>Valid until</Th>
              <Th>Items</Th>
              <Th>Status</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">View</Th>
            </tr>
          </thead>
          <tbody>
            {quotations.map((q) => (
              <tr key={q.id} className="hover:bg-canvas/60">
                <Td>
                  <Link href={`/quotations/${q.id}`} className="font-semibold text-brand-blue hover:underline">
                    {q.number}
                  </Link>
                </Td>
                <Td>{q.customer.name}</Td>
                <Td className="text-ink-500">{formatDate(q.date)}</Td>
                <Td className="text-ink-500">{q.validUntil ? formatDate(q.validUntil) : "—"}</Td>
                <Td>{q._count.items}</Td>
                <Td>
                  <StatusBadge status={q.status} />
                </Td>
                <Td className="text-right font-bold">{formatCurrency(q.total)}</Td>
                <Td className="text-right">
                  <Link
                    href={`/quotations/${q.id}`}
                    className="inline-flex w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 items-center justify-center text-ink-600"
                    title="View quotation"
                  >
                    <Eye size={15} />
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {quotations.length === 0 && (
          <EmptyState
            title="No quotations yet"
            description="Create a quotation for a customer; once approved it converts to a sales order."
            action={
              <NewButton href="/quotations/new">
                <Plus size={16} /> Create quotation
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
