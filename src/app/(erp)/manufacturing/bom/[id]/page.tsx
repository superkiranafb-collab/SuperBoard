import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, FileEdit, Package } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess, isApprover } from "@/lib/permissions";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  btnSecondary,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { updateBomStatus, deleteBom } from "@/lib/actions-mfg";

export const dynamic = "force-dynamic";

export default async function BomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const { id } = await params;
  const bom = await db.bom.findUnique({
    where: { id },
    include: {
      product: true,
      components: { include: { product: true } },
      _count: { select: { productionOrders: true } },
    },
  });
  if (!bom) notFound();

  const materialCost = bom.components.reduce(
    (s, c) => s + c.qtyPerUnit * (1 + c.scrapPct / 100) * c.product.costPrice,
    0
  );
  const batchCost = materialCost + bom.laborCost + bom.machineCost + bom.overheadCost;
  const perUnitCost = bom.yieldQty > 0 ? batchCost / bom.yieldQty : batchCost;
  const margin = bom.product.salePrice - perUnitCost;
  const marginPct = bom.product.salePrice > 0 ? (margin / bom.product.salePrice) * 100 : 0;
  const approver = isApprover(session.role);

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing · BOM"
        title={bom.name}
        subtitle={`${bom.code} · v${bom.version} · produces ${bom.product.name}`}
        action={
          <>
            <Link href="/manufacturing/bom" className={btnSecondary}>
              <ArrowLeft size={16} /> BOMs
            </Link>
            {approver && bom.status === "Draft" && (
              <form action={updateBomStatus}>
                <input type="hidden" name="id" value={bom.id} />
                <input type="hidden" name="status" value="Approved" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 bg-pastel-green text-pastel-green-ink hover:bg-[#C9F2DC] text-sm font-bold rounded-xl px-4 py-2.5 transition"
                >
                  <BadgeCheck size={15} /> Approve BOM
                </button>
              </form>
            )}
            {approver && bom.status === "Approved" && (
              <form action={updateBomStatus}>
                <input type="hidden" name="id" value={bom.id} />
                <input type="hidden" name="status" value="Draft" />
                <button type="submit" className={btnSecondary}>
                  <FileEdit size={15} /> Back to Draft
                </button>
              </form>
            )}
            {bom._count.productionOrders === 0 && (
              <DeleteButton action={deleteBom} id={bom.id} label="Delete BOM" />
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Components */}
        <Card className="xl:col-span-2">
          <div className="px-5 pt-5 flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-ink-900 flex items-center gap-2">
              <Package size={16} className="text-ink-400" /> Components
            </h2>
            <StatusBadge status={bom.status} />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Material</Th>
                <Th className="text-right">Qty / unit</Th>
                <Th className="text-right">Scrap %</Th>
                <Th className="text-right">Rate</Th>
                <Th className="text-right">Line cost</Th>
                <Th className="text-right">In stock</Th>
              </tr>
            </thead>
            <tbody>
              {bom.components.map((c) => {
                const lineCost = c.qtyPerUnit * (1 + c.scrapPct / 100) * c.product.costPrice;
                return (
                  <tr key={c.id} className="hover:bg-canvas/60">
                    <Td>
                      <span className="font-semibold">{c.product.name}</span>
                      <span className="block text-[11px] text-ink-500">{c.product.sku}</span>
                    </Td>
                    <Td className="text-right">{c.qtyPerUnit}</Td>
                    <Td className="text-right">{c.scrapPct}%</Td>
                    <Td className="text-right">{formatCurrency(c.product.costPrice)}</Td>
                    <Td className="text-right font-semibold">{formatCurrency(lineCost)}</Td>
                    <Td className="text-right text-ink-600">{c.product.stock}</Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        </Card>

        {/* Costing summary */}
        <Card className="p-5 h-fit">
          <h2 className="text-[15px] font-extrabold text-ink-900">Costing rollup</h2>
          <p className="text-[11px] text-ink-500 mt-0.5">
            Batch of {bom.yieldQty} unit{bom.yieldQty === 1 ? "" : "s"} · created {formatDate(bom.createdAt)}
          </p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-500">Raw material</dt>
              <dd className="font-semibold">{formatCurrency(materialCost)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-500">Labor</dt>
              <dd className="font-semibold">{formatCurrency(bom.laborCost)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-500">Machine</dt>
              <dd className="font-semibold">{formatCurrency(bom.machineCost)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-500">Overhead</dt>
              <dd className="font-semibold">{formatCurrency(bom.overheadCost)}</dd>
            </div>
            <div className="flex justify-between border-t border-canvas pt-2">
              <dt className="font-bold">Batch cost</dt>
              <dd className="font-bold">{formatCurrency(batchCost)}</dd>
            </div>
            <div className="flex justify-between text-base">
              <dt className="font-extrabold">Cost / unit</dt>
              <dd className="font-extrabold">{formatCurrency(perUnitCost)}</dd>
            </div>
          </dl>
          <div className="mt-4 rounded-2xl bg-canvas p-4 text-sm">
            <p className="flex justify-between text-ink-600">
              <span>Sale price</span>
              <span>{formatCurrency(bom.product.salePrice)}</span>
            </p>
            <p className="flex justify-between text-ink-600 mt-1">
              <span>Margin / unit</span>
              <span className={margin >= 0 ? "text-pastel-green-ink font-bold" : "text-brand-rose font-bold"}>
                {formatCurrency(margin)} ({marginPct.toFixed(1)}%)
              </span>
            </p>
          </div>
          {bom.notes && (
            <p className="mt-3 text-xs text-ink-500 border-t border-canvas pt-3">{bom.notes}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
