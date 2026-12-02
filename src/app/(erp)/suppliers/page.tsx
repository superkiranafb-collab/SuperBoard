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
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { deleteSupplier } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard"); }
  const suppliers = await db.supplier.findMany({
    include: { purchases: { where: { status: { not: "Cancelled" } } } },
    orderBy: { name: "asc" },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Suppliers"
        subtitle={`${suppliers.length} suppliers`}
        action={
          <NewButton href="/suppliers/new">
            <Plus size={16} /> Add supplier
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Supplier</Th>
              <Th>Contact</Th>
              <Th>City</Th>
              <Th>Purchase orders</Th>
              <Th className="text-right">Total purchased</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => {
              const spent = s.purchases.reduce((sum, p) => sum + p.total, 0);
              return (
                <tr key={s.id} className="hover:bg-canvas/60">
                  <Td>
                    <div className="flex items-center gap-3"><RecordImage src={s.imageUrl} name={s.name} /><p className="font-semibold text-ink-900">{s.name}</p></div>
                    {s.gstin && <p className="text-xs text-ink-500">GSTIN {s.gstin}</p>}
                  </Td>
                  <Td>
                    <p>{s.email || "—"}</p>
                    <p className="text-xs text-ink-500">{s.phone || ""}</p>
                  </Td>
                  <Td>{s.city || "—"}</Td>
                  <Td>{s.purchases.length}</Td>
                  <Td className="text-right font-bold">{formatCurrency(spent)}</Td>
                  <Td>
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/suppliers/${s.id}/edit`}
                        className="w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 flex items-center justify-center text-ink-600"
                        title="Edit"
                      >
                        <Pencil size={14} />
                      </Link>
                      <DeleteButton action={deleteSupplier} id={s.id} label="Delete supplier" />
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        {suppliers.length === 0 && (
          <EmptyState
            title="No suppliers yet"
            description="Add suppliers to create purchase orders."
            action={
              <NewButton href="/suppliers/new">
                <Plus size={16} /> Add supplier
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
