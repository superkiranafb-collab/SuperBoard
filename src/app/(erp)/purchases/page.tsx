import Link from "next/link";
import { Plus, CheckCircle2, XCircle } from "lucide-react";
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
  btnPrimary,
  btnDanger,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { updatePurchaseStatus, deletePurchase } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard"); }
  const purchases = await db.purchaseOrder.findMany({
    include: { supplier: true, _count: { select: { items: true } } },
    orderBy: { date: "desc" },
  });

  const totalPurchases = purchases
    .filter((p) => p.status !== "Cancelled")
    .reduce((s, p) => s + p.total, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Procurement"
        title="Purchases"
        subtitle={`${purchases.length} purchase bills · ${formatCurrency(totalPurchases)} total`}
        action={
          <NewButton href="/purchases/new">
            <Plus size={16} /> Add Purchase
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>PO #</Th>
              <Th>Bill #</Th>
              <Th>Supplier</Th>
              <Th>Date</Th>
              <Th>Items</Th>
              <Th>Status</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {purchases.map((p) => (
              <tr key={p.id} className="hover:bg-canvas/60">
                <Td>
                  <Link href={`/purchases/${p.id}`} className="font-semibold text-brand-blue hover:underline">
                    {p.number}
                  </Link>
                </Td>
                <Td className="text-ink-500">{p.billNumber || "—"}</Td>
                <Td>{p.supplier.name}</Td>
                <Td className="text-ink-500">{formatDate(p.date)}</Td>
                <Td>{p._count.items}</Td>
                <Td>
                  <StatusBadge status={p.status} />
                </Td>
                <Td className="text-right font-bold">{formatCurrency(p.total)}</Td>
                <Td>
                  <div className="flex items-center justify-end gap-1.5">
                    {p.status === "Ordered" && (
                      <form action={updatePurchaseStatus}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="status" value="Received" />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 text-xs font-bold bg-brand-emerald/10 text-brand-emerald hover:bg-brand-emerald/20 rounded-lg px-2.5 py-2 transition"
                          title="Mark received (adds stock)"
                        >
                          <CheckCircle2 size={14} /> Receive
                        </button>
                      </form>
                    )}
                    {p.status === "Ordered" && (
                      <form action={updatePurchaseStatus}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="status" value="Cancelled" />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 text-xs font-bold bg-brand-rose/10 text-brand-rose hover:bg-brand-rose/20 rounded-lg px-2.5 py-2 transition"
                          title="Cancel purchase order"
                        >
                          <XCircle size={14} /> Cancel
                        </button>
                      </form>
                    )}
                    <DeleteButton action={deletePurchase} id={p.id} label="Delete purchase order" />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {purchases.length === 0 && (
          <EmptyState
            title="No purchase bills yet"
            description="Add a GST purchase bill to restock inventory from suppliers."
            action={
              <NewButton href="/purchases/new">
                <Plus size={16} /> Add Purchase
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
