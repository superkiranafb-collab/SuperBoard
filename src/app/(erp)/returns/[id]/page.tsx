import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, Undo2, PackageCheck } from "lucide-react";
import { db } from "@/lib/db";
import {
  PageHeader,
  Card,
  StatusBadge,
  btnPrimary,
  btnSecondary,
  TableWrap,
  Th,
  Td,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { setReturnStatus, deleteReturn } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ReturnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const ret = await db.salesReturn.findUnique({
    where: { id },
    include: {
      customer: true,
      order: { select: { id: true, number: true } },
      items: { include: { product: { select: { name: true, sku: true, unit: true } } } },
    },
  });
  if (!ret) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title={ret.number}
        subtitle={`Sales return · ${ret.customer.shopName || ret.customer.name} · ${formatDate(ret.date)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/returns" className={btnSecondary}>
              <ArrowLeft size={16} /> Returns
            </Link>
            <Link href={`/returns/${ret.id}/print`} className={btnPrimary}>
              <Printer size={15} /> Print
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold text-ink-900">Returned items</h2>
            <StatusBadge status={ret.status} />
          </div>
          <TableWrap>
            <thead>
              <tr><Th>Product</Th><Th>Qty</Th><Th>Rate</Th><Th className="text-right">Amount</Th></tr>
            </thead>
            <tbody>
              {ret.items.map((it) => (
                <tr key={it.id}>
                  <Td>
                    <span className="font-semibold">{it.product.name}</span>
                    <span className="block text-[10px] text-ink-400 font-mono">{it.product.sku}</span>
                  </Td>
                  <Td className="font-bold">{it.qty}</Td>
                  <Td>{formatCurrency(it.price)}</Td>
                  <Td className="text-right font-bold">{formatCurrency(it.total)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="p-5 pt-3 space-y-1.5 text-sm border-t border-line">
            <p className="flex justify-between"><span className="text-ink-500">Subtotal</span><span className="font-semibold">{formatCurrency(ret.subtotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">GST</span><span className="font-semibold">{formatCurrency(ret.tax)}</span></p>
            <p className="flex justify-between border-t border-line pt-2 text-base"><span className="font-bold">Return value</span><span className="font-extrabold">{formatCurrency(ret.total)}</span></p>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 flex items-center gap-2"><Undo2 size={16} /> Workflow</h2>
            <form action={setReturnStatus} className="mt-3 flex flex-col sm:flex-row gap-2">
              <input type="hidden" name="id" value={ret.id} />
              <select name="status" defaultValue={ret.status} className="flex-1 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm">
                {["Received", "Rejected"].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button type="submit" className={btnSecondary}>Update</button>
            </form>
            <p className="mt-3 flex items-start gap-2 text-[11px] text-ink-500 leading-snug">
              <PackageCheck size={14} className="mt-0.5 shrink-0 text-pastel-green-ink" />
              {ret.restockedAt
                ? `Stock was restocked on ${formatDate(ret.restockedAt)} (once only).`
                : "Only order-linked quantities not exceeding the original sale can be received; refunds require a separate audited payment reversal."}
            </p>
            {!ret.restockedAt && (
              <div className="mt-3 pt-3 border-t border-canvas">
                <DeleteButton action={deleteReturn} id={ret.id} label="Delete this return" />
              </div>
            )}
          </Card>

          <Card className="p-5 text-[12px] space-y-2">
            <h2 className="font-bold text-ink-900 !mb-3">Details</h2>
            <p className="flex justify-between"><span className="text-ink-500">Reason</span><span className="font-semibold">{ret.reason || "—"}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Linked order</span><span className="font-semibold">{ret.order ? <Link href={`/sales/${ret.order.id}`} className="text-brand-emerald hover:underline">{ret.order.number}</Link> : "—"}</span></p>
            {ret.notes && <p className="pt-2 border-t border-canvas text-ink-600 whitespace-pre-line">{ret.notes}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
