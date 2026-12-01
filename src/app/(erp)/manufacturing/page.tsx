import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Factory, ListTree, ClipboardCheck, BadgeCheck, ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  CardHeader,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  StatCard,
  NewButton,
} from "@/components/ui";
import { PRODUCTION_STAGES, STAGE_LABEL, type ProductionStage } from "@/lib/workflow-constants";

export const dynamic = "force-dynamic";

export default async function ManufacturingOverviewPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [orders, bomCount, approvedBoms, completedThisMonth, inspections] = await Promise.all([
    db.productionOrder.findMany({
      include: { product: true, bom: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.bom.count(),
    db.bom.count({ where: { status: "Approved" } }),
    db.productionOrder.count({
      where: { stage: "FinishedGoodsReceived", completedAt: { gte: monthStart } },
    }),
    db.qualityInspection.count({ where: { passed: false } }),
  ]);

  const active = orders.filter(
    (o) => o.stage !== "FinishedGoodsReceived"
  );
  const stageCounts = new Map<string, number>();
  for (const o of orders) stageCounts.set(o.stage, (stageCounts.get(o.stage) || 0) + 1);

  const stageIndex = (stage: string) =>
    Math.max(0, PRODUCTION_STAGES.indexOf(stage as ProductionStage));

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing"
        title="Production"
        subtitle="Plan, issue materials, and track orders from Planned to Finished Goods"
        action={
          <NewButton href="/manufacturing/production-orders/new">
            <Plus size={16} /> New production order
          </NewButton>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard label="Active orders" value={String(active.length)} icon={Factory} tone="amber" />
        <StatCard label="Completed (month)" value={String(completedThisMonth)} icon={ClipboardCheck} tone="green" />
        <StatCard label="Approved BOMs" value={`${approvedBoms}/${bomCount}`} icon={ListTree} tone="blue" />
        <StatCard label="QC failures logged" value={String(inspections)} icon={BadgeCheck} tone="red" />
      </div>

      {/* Stage funnel */}
      <Card className="p-5 mb-5">
        <h2 className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-ink-400">
          Stage funnel · last 50 orders
        </h2>
        <div className="mt-3 grid grid-cols-4 sm:grid-cols-8 gap-2">
          {PRODUCTION_STAGES.map((stage) => (
            <div key={stage} className="text-center">
              <p className="text-lg font-extrabold text-ink-900 leading-none">
                {stageCounts.get(stage) || 0}
              </p>
              <p className="text-[9px] font-bold text-ink-500 mt-1 leading-tight">
                {STAGE_LABEL[stage]}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={Factory}
          title="Production orders"
          subtitle="Latest 50 · open to progress an order"
          right={
            <Link href="/manufacturing/production-orders" className="text-xs font-bold text-brand-blue hover:underline">
              View all →
            </Link>
          }
        />
        <TableWrap>
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Product</Th>
              <Th>Qty</Th>
              <Th>Stage</Th>
              <Th>Progress</Th>
              <Th>Due</Th>
            </tr>
          </thead>
          <tbody>
            {active.slice(0, 12).map((o) => {
              const idx = stageIndex(o.stage);
              const pct = ((idx + 1) / PRODUCTION_STAGES.length) * 100;
              return (
                <tr key={o.id} className="hover:bg-canvas/60">
                  <Td>
                    <Link
                      href={`/manufacturing/production-orders/${o.id}`}
                      className="font-semibold text-brand-blue hover:underline"
                    >
                      {o.number}
                    </Link>
                  </Td>
                  <Td className="font-medium">{o.product.name}</Td>
                  <Td>{o.qty}</Td>
                  <Td>
                    <StatusBadge status={o.stage} />
                  </Td>
                  <Td className="w-40">
                    <div className="h-1.5 rounded-full bg-canvas overflow-hidden">
                      <div className="h-full bg-brand-emerald" style={{ width: `${pct}%` }} />
                    </div>
                  </Td>
                  <Td className="text-ink-500">{o.dueDate ? formatDate(o.dueDate) : "—"}</Td>
                </tr>
              );
            })}
            {active.length === 0 && (
              <tr>
                <Td colSpan={6} className="text-center text-ink-500 py-8">
                  No active production orders —{" "}
                  <Link href="/manufacturing/production-orders/new" className="underline text-brand-blue">
                    create the first one <ArrowRight size={12} className="inline" />
                  </Link>
                </Td>
              </tr>
            )}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  );
}
