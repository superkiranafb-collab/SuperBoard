import RecordImage from "@/components/RecordImage";
import Link from "next/link";
import { Plus, Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/utils";
import {
  PageHeader,
  Card,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
  StatusBadge,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { deleteCustomer } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard"); }
  const customers = await db.customer.findMany({
    include: {
      orders: { where: { status: { not: "Cancelled" } } },
      assignedSalesman: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Customers"
        subtitle={`${customers.length} customers`}
        action={
          <NewButton href="/customers/new">
            <Plus size={16} /> Add customer
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Customer</Th>
              <Th>Contact</Th>
              <Th>City</Th>
              <Th>Salesman</Th>
              <Th>Credit limit</Th>
              <Th>Status</Th>
              <Th>Orders</Th>
              <Th className="text-right">Total spent</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => {
              const spent = c.orders.reduce((s, o) => s + o.total, 0);
              return (
                <tr key={c.id} className="hover:bg-canvas/60">
                  <Td>
                    <div className="flex items-center gap-3"><RecordImage src={c.imageUrl} name={c.name} /><p className="font-semibold text-ink-900">{c.shopName || c.name}</p></div>
                    <p className="text-xs text-ink-500">
                      {c.customerCode || "—"} · {c.name}
                    </p>
                  </Td>
                  <Td>
                    <p>{c.phone || "—"}</p>
                    <p className="text-xs text-ink-500">{c.email || c.mobile || ""}</p>
                  </Td>
                  <Td>{c.city || "—"}</Td>
                  <Td className="text-ink-600 text-xs">{c.assignedSalesman?.name || "—"}</Td>
                  <Td className="text-ink-600">
                    {c.creditLimit > 0 ? formatCurrency(c.creditLimit) : "—"}
                  </Td>
                  <Td>
                    <StatusBadge status={c.active ? "Active" : "Inactive"} />
                  </Td>
                  <Td>{c.orders.length}</Td>
                  <Td className="text-right font-bold">{formatCurrency(spent)}</Td>
                  <Td>
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/customers/${c.id}/edit`}
                        className="w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 flex items-center justify-center text-ink-600"
                        title="Edit"
                      >
                        <Pencil size={14} />
                      </Link>
                      <DeleteButton action={deleteCustomer} id={c.id} label="Delete customer" />
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        {customers.length === 0 && (
          <EmptyState
            title="No customers yet"
            description="Add your first customer to start creating sales orders."
            action={
              <NewButton href="/customers/new">
                <Plus size={16} /> Add customer
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
