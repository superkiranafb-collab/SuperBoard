import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Play,
  PackageCheck,
  FlaskConical,
  Boxes,
  AlertTriangle,
  Truck,
} from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { cn, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  CardHeader,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  Field,
  inputClass,
  btnPrimary,
  btnSecondary,
  Badge,
} from "@/components/ui";
import {
  advanceStage,
  issueBomMaterials,
  recordInspection,
  receiveFinishedGoods,
} from "@/lib/actions-mfg";
import {
  PRODUCTION_STAGES,
  STAGE_LABEL,
  type ProductionStage,
} from "@/lib/workflow-constants";

export const dynamic = "force-dynamic";

export default async function ProductionOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const { id } = await params;
  const { error } = await searchParams;
  const po = await db.productionOrder.findUnique({
    where: { id },
    include: {
      product: true,
      salesOrder: { include: { customer: true } },
      bom: {
        include: { components: { include: { product: true } } },
      },
      issues: { include: { product: true }, orderBy: { createdAt: "asc" } },
      inspections: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!po) notFound();

  const stageIdx = PRODUCTION_STAGES.indexOf(po.stage as ProductionStage);
  const isDone = po.stage === "FinishedGoodsReceived";

  const issuedMap = new Map<string, number>();
  for (const i of po.issues) issuedMap.set(i.productId, (issuedMap.get(i.productId) || 0) + i.qty);

  const requirements =
    po.bom?.components.map((c) => {
      const rawRequired = c.qtyPerUnit * (1 + c.scrapPct / 100) * po.qty;
      const required = Math.ceil(rawRequired);
      const issued = issuedMap.get(c.productId) || 0;
      const remaining = Math.max(0, required - issued);
      const stock = c.product.stock;
      return { component: c, required, issued, remaining, stock, ok: stock >= remaining && Number.isInteger(rawRequired) };
    }) ?? [];
  const materialShort = requirements.some((r) => !r.ok);

  const latestFinished=po.inspections.find(i=>i.kind==="Finished");
  const nextAction = (() => {
    switch (po.stage as ProductionStage) {
      case "Planned":
        return { label: "Request materials", icon: ClipboardList };
      case "MaterialRequested":
        return null; // material issue button handles this step
      case "MaterialIssued":
        return { label: "Start production", icon: Play };
      case "ProductionStarted":
        return { label: "Mark in progress", icon: Play };
      case "InProgress":
        return { label: "Send to quality inspection", icon: FlaskConical };
      case "QualityInspection":
        return latestFinished?.passed ? { label: "Complete production", icon: Check } : null;
      case "ProductionCompleted":
        return null; // FG receipt form handles this step
      default:
        return null;
    }
  })();

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing · Order"
        title={po.number}
        subtitle={`${po.product.name} · ${po.qty} units${po.workCenter ? ` · ${po.workCenter}` : ""}`}
        action={
          <Link href="/manufacturing/production-orders" className={btnSecondary}>
            <ArrowLeft size={16} /> Orders
          </Link>
        }
      />

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-pastel-red bg-pastel-red/40 px-4 py-3 text-sm font-semibold text-pastel-red-ink">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {/* Stage pipeline */}
      <Card className="p-3 sm:p-5 mb-4">
        <div className="max-w-full overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]" role="group" aria-label="Production stages; scroll horizontally on small screens" tabIndex={0}>
        <ol className="flex items-center min-w-[760px]">
          {PRODUCTION_STAGES.map((stage, i) => {
            const done = i < stageIdx || isDone;
            const current = i === stageIdx && !isDone;
            return (
              <li key={stage} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center gap-1.5 w-24">
                  <span
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold transition",
                      done
                        ? "bg-brand-emerald text-white"
                        : current
                          ? "bg-brand-black text-white ring-4 ring-pastel-green"
                          : "bg-canvas text-ink-400"
                    )}
                  >
                    {done ? <Check size={14} /> : i + 1}
                  </span>
                  <span
                    className={cn(
                      "text-[9px] font-bold text-center leading-tight",
                      current ? "text-ink-900" : "text-ink-400"
                    )}
                  >
                    {STAGE_LABEL[stage]}
                  </span>
                </div>
                {i < PRODUCTION_STAGES.length - 1 && (
                  <div className={cn("h-0.5 flex-1 -mt-5", i < stageIdx ? "bg-brand-emerald" : "bg-canvas")} />
                )}
              </li>
            );
          })}
        </ol>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          {/* Material requirements */}
          <Card>
            <CardHeader
              icon={Boxes}
              title="Material requirements vs stock"
              subtitle={po.bom ? `BOM ${po.bom.code} · ${po.bom.name}${po.bom.status!=="Approved"?" · NOT APPROVED":""}` : "No BOM attached"}
              right={
                !isDone && po.bom && po.bom.status==="Approved" && ["Admin","Manager","Production","Inventory"].includes(session.role) && po.issues.length===0 && (
                  <form action={issueBomMaterials}>
                    <input type="hidden" name="id" value={po.id} />
                    <button
                      type="submit"
                      disabled={materialShort || requirements.length===0 || po.bom?.status!=="Approved"}
                      className={btnPrimary + " disabled:opacity-50"}
                      title={materialShort ? "Stock shortage — purchase before issuing" : undefined}
                    >
                      Issue BOM materials
                    </button>
                  </form>
                )
              }
            />
            <TableWrap>
              <thead>
                <tr>
                  <Th>Component</Th>
                  <Th className="text-right">Required</Th>
                  <Th className="text-right">Issued</Th>
                  <Th className="text-right">Remaining</Th>
                  <Th className="text-right">Stock</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {requirements.map(({ component, required, issued, remaining, stock, ok }) => (
                  <tr key={component.id} className="hover:bg-canvas/60">
                    <Td>
                      <span className="font-semibold">{component.product.name}</span>
                      <span className="block text-[11px] text-ink-500">{component.product.sku}</span>
                    </Td>
                    <Td className="text-right">{required.toFixed(2)}</Td>
                    <Td className="text-right">{issued.toFixed(2)}</Td>
                    <Td className="text-right">{remaining.toFixed(2)}</Td>
                    <Td className="text-right">{stock}</Td>
                    <Td>
                      <Badge tone={ok ? "emerald" : "rose"}>{ok ? "OK" : "Shortage"}</Badge>
                    </Td>
                  </tr>
                ))}
                {requirements.length === 0 && (
                  <tr>
                    <Td colSpan={6} className="text-center text-ink-500 py-6">
                      {po.bom ? "BOM has no components." : "Attach a BOM to see requirements."}
                    </Td>
                  </tr>
                )}
              </tbody>
            </TableWrap>
            {materialShort && !isDone && (
              <p className="px-5 pb-4 text-[11px] font-semibold text-brand-rose flex items-center gap-1.5">
                <AlertTriangle size={12} /> Insufficient stock — raise a purchase order before issuing.
              </p>
            )}
          </Card>

          {/* Issued history */}
          <Card>
            <CardHeader
              icon={Truck}
              title="Material issue log"
              subtitle="Each issue writes an inventory ledger transaction"
            />
            <TableWrap>
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Component</Th>
                  <Th className="text-right">Qty</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody>
                {po.issues.map((i) => (
                  <tr key={i.id}>
                    <Td className="text-ink-500 text-xs whitespace-nowrap">
                      {new Date(i.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </Td>
                    <Td className="font-medium">{i.product.name}</Td>
                    <Td className="text-right font-semibold">{i.qty}</Td>
                    <Td className="text-xs text-ink-500">{i.note || "—"}</Td>
                  </tr>
                ))}
                {po.issues.length === 0 && (
                  <tr>
                    <Td colSpan={4} className="text-center text-ink-500 py-6">
                      No materials issued yet.
                    </Td>
                  </tr>
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>

        {/* Right column: status + actions */}
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-extrabold text-ink-900">Order status</h2>
            <div className="mt-3 flex items-center gap-2">
              <StatusBadge status={po.stage} />
              {isDone && <Badge tone="emerald">Closed</Badge>}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[10px] font-bold uppercase text-ink-400">Product</dt>
                <dd className="font-semibold text-ink-900">{po.product.name}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-ink-400">Qty</dt>
                <dd className="font-semibold text-ink-900">{po.qty}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-ink-400">Due</dt>
                <dd className="font-semibold text-ink-900">{po.dueDate ? formatDate(po.dueDate) : "—"}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-ink-400">BOM</dt>
                <dd className="font-semibold text-ink-900">{po.bom ? po.bom.code : "—"}</dd>
              </div>
              {po.salesOrder && (
                <div className="col-span-2">
                  <dt className="text-[10px] font-bold uppercase text-ink-400">Sales order</dt>
                  <dd>
                    <Link href={`/sales/${po.salesOrder.id}`} className="font-semibold text-brand-blue hover:underline">
                      {po.salesOrder.number} · {po.salesOrder.customer.name}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>

            {/* Contextual next step */}
            {nextAction && (
              <form action={advanceStage} className="mt-5">
                <input type="hidden" name="id" value={po.id} />
                <button type="submit" className={btnPrimary + " w-full"}>
                  <nextAction.icon size={15} /> {nextAction.label}
                </button>
              </form>
            )}

            {/* Finished goods receipt */}
            {po.stage === "ProductionCompleted" && ["Admin","Manager","Production","Inventory"].includes(session.role) && (
              <form action={receiveFinishedGoods} className="mt-5 border border-pastel-green bg-pastel-green/30 rounded-2xl p-4">
                <input type="hidden" name="id" value={po.id} />
                <p className="text-xs font-bold text-pastel-green-ink flex items-center gap-1.5">
                  <PackageCheck size={14} /> Received quantity into FG stock
                </p>
                <input
                  type="number"
                  name="qty"
                  min={1}
                  step="1"
                  defaultValue={Math.floor(po.qty)}
                  max={Math.floor(po.qty)}
                  required
                  className={inputClass + " mt-2"}
                />
                <button type="submit" className={btnPrimary + " w-full mt-3"}>
                  Receive into inventory
                </button>
              </form>
            )}
          </Card>

          {/* Quality inspection */}
          {(po.stage === "QualityInspection" || po.stage === "ProductionStarted" || po.stage === "InProgress" || po.inspections.length > 0) && (
            <Card className="p-5">
              <h2 className="text-[15px] font-extrabold text-ink-900 flex items-center gap-2">
                <FlaskConical size={16} className="text-ink-400" /> Quality inspection
              </h2>
              {["Admin","Manager","QC"].includes(session.role) && (
              <form action={recordInspection} className="mt-3 space-y-3">
                <input type="hidden" name="productionOrderId" value={po.id} />
                <div className="flex gap-2">
                  <select name="kind" className={inputClass}>
                    <option>Finished</option>
                    <option>InProcess</option>
                  </select>
                  <input name="inspector" placeholder="Inspector" className={inputClass} />
                </div>
                <select name="passed" className={inputClass} defaultValue="true">
                  <option value="true">Pass</option>
                  <option value="false">Fail (needs rework)</option>
                </select>
                <input name="rejectionReason" placeholder="Rejection reason (if failed)" className={inputClass} />
                <button type="submit" className={btnSecondary + " w-full justify-center"}>
                  Record inspection
                </button>
              </form>
              )}

              {po.inspections.length > 0 && (
                <ul className="mt-4 space-y-2 max-h-48 overflow-y-auto">
                  {po.inspections.map((insp) => (
                    <li
                      key={insp.id}
                      className="text-xs border border-canvas rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span>
                        <Badge tone={insp.passed ? "emerald" : "rose"}>
                          {insp.passed ? "PASS" : "FAIL"}
                        </Badge>{" "}
                        <span className="text-ink-500">{insp.kind}</span>
                        {insp.rejectionReason && (
                          <span className="block text-ink-500 mt-1">{insp.rejectionReason}</span>
                        )}
                      </span>
                      <span className="text-[10px] text-ink-400 whitespace-nowrap">
                        {new Date(insp.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
