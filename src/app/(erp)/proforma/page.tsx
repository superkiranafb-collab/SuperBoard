import Link from "next/link";
import { Plus } from "lucide-react";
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
  Badge,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProformaPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const proformas = await db.proformaInvoice.findMany({
    include: { customer: { select: { id: true, name: true, shopName: true } }, items: true },
    orderBy: { date: "desc" },
  });
  const open = proformas.filter((p) => p.status === "Draft" || p.status === "Sent");
  const openValue = open.reduce((s, p) => s + p.total, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Proforma Invoices"
        subtitle={`${proformas.length} proformas · ${open.length} open worth ${formatCurrency(openValue)}`}
        action={
          <NewButton href="/proforma/new">
            <Plus size={16} /> Add Proforma
          </NewButton>
        }
      />

      <Card>
        <div className="flex items-center justify-between p-5 pb-3">
          <h2 className="font-bold text-ink-900">All proformas</h2>
          <CsvButton
            filename="proforma-invoices.csv"
            rows={proformas.map((p) => ({
              Number: p.number,
              Customer: p.customer.shopName || p.customer.name,
              Date: formatDate(p.date),
              Total: Math.round(p.total),
              Status: p.status,
            }))}
          />
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Number</Th>
              <Th>Customer</Th>
              <Th>Date</Th>
              <Th>Items</Th>
              <Th>Amount</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {proformas.map((p) => (
              <tr key={p.id} className="hover:bg-canvas/60">
                <Td className="font-mono font-bold text-[13px]">{p.number}</Td>
                <Td className="font-semibold">{p.customer.shopName || p.customer.name}</Td>
                <Td className="text-ink-500">{formatDate(p.date)}</Td>
                <Td>{p.items.length}</Td>
                <Td className="font-bold">{formatCurrency(p.total)}</Td>
                <Td><StatusBadge status={p.status} /></Td>
                <Td className="text-right">
                  <Link href={`/proforma/${p.id}`} className="text-[12px] font-bold text-brand-emerald hover:underline">
                    Open →
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {proformas.length === 0 && (
          <EmptyState
            title="No proforma invoices yet"
            description="Create a proforma to quote a price before order confirmation."
            action={
              <NewButton href="/proforma/new">
                <Plus size={16} /> Add Proforma
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
