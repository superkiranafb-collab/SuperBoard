import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, FileText } from "lucide-react";
import { db } from "@/lib/db";
import {
  PageHeader,
  Card,
  StatusBadge,
  btnSecondary,
  btnPrimary,
  TableWrap,
  Th,
  Td,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { setProformaStatus, convertProformaToOrder, deleteProforma } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProformaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const pf = await db.proformaInvoice.findUnique({
    where: { id },
    include: {
      customer: true,
      items: { include: { product: { select: { name: true, sku: true, unit: true } } } },
    },
  });
  if (!pf) notFound();

  const isOpen = pf.status === "Draft" || pf.status === "Sent";

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title={pf.number}
        subtitle={`Proforma · ${pf.customer.shopName || pf.customer.name} · ${formatDate(pf.date)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/proforma" className={btnSecondary}>
              <ArrowLeft size={16} /> Proformas
            </Link>
            <Link href={`/proforma/${pf.id}/print`} className={btnPrimary}>
              <Printer size={15} /> Print
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Items */}
        <Card className="xl:col-span-2">
          <div className="flex items-center justify-between p-5 pb-3">
            <h2 className="font-bold text-ink-900">Line items</h2>
            <StatusBadge status={pf.status} />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Qty</Th>
                <Th>Rate</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {pf.items.map((it) => (
                <tr key={it.id}>
                  <Td>
                    <span className="font-semibold">{it.product.name}</span>
                    <span className="block text-[10px] text-ink-400 font-mono">{it.product.sku}</span>
                  </Td>
                  <Td>{it.qty}</Td>
                  <Td>{formatCurrency(it.price)}</Td>
                  <Td className="text-right font-bold">{formatCurrency(it.total)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="p-5 pt-3 space-y-1.5 text-sm border-t border-line">
            <p className="flex justify-between"><span className="text-ink-500">Subtotal</span><span className="font-semibold">{formatCurrency(pf.subtotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Discount</span><span className="font-semibold text-brand-emerald">−{formatCurrency(pf.discount)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">GST</span><span className="font-semibold">{formatCurrency(pf.tax)}</span></p>
            <p className="flex justify-between border-t border-line pt-2 text-base"><span className="font-bold">Total</span><span className="font-extrabold">{formatCurrency(pf.total)}</span></p>
          </div>
        </Card>

        {/* Actions + meta */}
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h2 className="font-bold text-ink-900">Workflow</h2>
            {isOpen ? (
              <>
                <form action={convertProformaToOrder}>
                  <input type="hidden" name="id" value={pf.id} />
                  <button type="submit" className={`${btnPrimary} w-full justify-center`}>
                    <FileText size={15} /> Convert to Order
                  </button>
                </form>
                <form action={setProformaStatus} className="flex flex-col sm:flex-row gap-2">
                  <input type="hidden" name="id" value={pf.id} />
                  <select name="status" defaultValue={pf.status} className="flex-1 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm">
                    {["Draft", "Sent", "Paid", "Cancelled"].map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                  <button type="submit" className={btnSecondary}>Update</button>
                </form>
              </>
            ) : pf.status === "Converted" ? (
              <p className="text-[12px] text-ink-600 leading-relaxed">
                Converted to an order.{" "}
                {pf.orderId && (
                  <Link href={`/sales/${pf.orderId}`} className="font-bold text-brand-emerald hover:underline">
                    Open order →
                  </Link>
                )}
              </p>
            ) : (
              <p className="text-[12px] text-ink-600">This proforma is {pf.status.toLowerCase()}.</p>
            )}
            {pf.status !== "Converted" && (
              <div className="pt-1 border-t border-canvas">
                <DeleteButton action={deleteProforma} id={pf.id} label="Delete this proforma" />
              </div>
            )}
          </Card>

          <Card className="p-5 text-[12px] space-y-2">
            <h2 className="font-bold text-ink-900 !mb-3">Details</h2>
            <p className="flex justify-between"><span className="text-ink-500">Bill to</span><span className="font-semibold text-right">{pf.customer.shopName || pf.customer.name}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Valid until</span><span className="font-semibold">{pf.validUntil ? formatDate(pf.validUntil) : "—"}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Terms</span><span className="font-semibold text-right max-w-[60%]">{pf.terms || "—"}</span></p>
            {pf.notes && (
              <p className="pt-2 border-t border-canvas text-ink-600 whitespace-pre-line">{pf.notes}</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
