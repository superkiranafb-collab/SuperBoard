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

export default async function BomListPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const boms = await db.bom.findMany({
    include: {
      product: true,
      components: { include: { product: true } },
      _count: { select: { productionOrders: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const materialCost = (b: (typeof boms)[number]) =>
    b.components.reduce(
      (s, c) => s + c.qtyPerUnit * (1 + c.scrapPct / 100) * c.product.costPrice,
      0
    );

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing"
        title="Bill of Materials"
        subtitle={`${boms.length} BOM${boms.length === 1 ? "" : "s"} · recipes for finished goods`}
        action={
          <NewButton href="/manufacturing/bom/new">
            <Plus size={16} /> New BOM
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Code</Th>
              <Th>Name</Th>
              <Th>Product</Th>
              <Th>Components</Th>
              <Th>Material cost</Th>
              <Th>Uses</Th>
              <Th>Status</Th>
              <Th>Created</Th>
              <Th className="text-right">View</Th>
            </tr>
          </thead>
          <tbody>
            {boms.map((b) => (
              <tr key={b.id} className="hover:bg-canvas/60">
                <Td>
                  <Link href={`/manufacturing/bom/${b.id}`} className="font-semibold text-brand-blue hover:underline">
                    {b.code}
                  </Link>
                </Td>
                <Td className="font-medium">{b.name}</Td>
                <Td className="text-ink-600">{b.product.name}</Td>
                <Td>{b.components.length}</Td>
                <Td className="font-semibold">{formatCurrency(materialCost(b))}</Td>
                <Td className="text-ink-600">{b._count.productionOrders} orders</Td>
                <Td>
                  <StatusBadge status={b.status} />
                </Td>
                <Td className="text-ink-500">{formatDate(b.createdAt)}</Td>
                <Td className="text-right">
                  <Link
                    href={`/manufacturing/bom/${b.id}`}
                    className="inline-flex w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 items-center justify-center text-ink-600"
                    title="View BOM"
                  >
                    <Eye size={15} />
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {boms.length === 0 && (
          <EmptyState
            title="No BOMs yet"
            description="Define what goes into each finished product before planning production."
            action={
              <NewButton href="/manufacturing/bom/new">
                <Plus size={16} /> Create BOM
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
