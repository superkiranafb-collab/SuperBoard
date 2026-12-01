import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Send, CheckCircle2, XCircle, ArrowRightCircle, Receipt } from "lucide-react";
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
import PrintButton from "@/components/PrintButton";
import {
  updateQuotationStatus,
  deleteQuotation,
  convertQuotationToOrder,
} from "@/lib/actions-quotations";

export const dynamic = "force-dynamic";

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "quotations")) redirect("/dashboard");

  const { id } = await params;
  const quote = await db.quotation.findUnique({
    where: { id },
    include: { customer: true, items: { include: { product: true } } },
  });
  if (!quote) notFound();

  const approver = isApprover(session.role);
  const canConvert = quote.status === "Approved" || quote.status === "Sent";
  const linkedOrder = quote.orderId
    ? await db.order.findUnique({ where: { id: quote.orderId }, select: { id: true, number: true } })
    : null;

  return (
    <div>
      <PageHeader
        eyebrow="Sales · Quotation"
        title={quote.number}
        subtitle={`${quote.customer.name} · ${formatDate(quote.date)}`}
        action={
          <>
            <Link href="/quotations" className={btnSecondary}>
              <ArrowLeft size={16} /> Quotations
            </Link>
            <PrintButton />
            {quote.status !== "Converted" && (
              <DeleteButton action={deleteQuotation} id={quote.id} label="Delete quotation" />
            )}
          </>
        }
      />

      {/* Action bar */}
      <Card className="p-4 mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge status={quote.status} />
        {quote.validUntil && (
          <span className="text-xs text-ink-500">valid until {formatDate(quote.validUntil)}</span>
        )}
        <div className="flex flex-wrap gap-2 ml-auto">
          {quote.status === "Draft" && (
            <form action={updateQuotationStatus}>
              <input type="hidden" name="id" value={quote.id} />
              <input type="hidden" name="status" value="Sent" />
              <button type="submit" className={btnSecondary}>
                <Send size={15} /> Mark sent
              </button>
            </form>
          )}
          {["Sent", "Draft"].includes(quote.status) && approver && (
            <>
              <form action={updateQuotationStatus}>
                <input type="hidden" name="id" value={quote.id} />
                <input type="hidden" name="status" value="Approved" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 bg-pastel-green text-pastel-green-ink hover:bg-[#C9F2DC] text-sm font-bold rounded-xl px-4 py-2.5 transition"
                >
                  <CheckCircle2 size={15} /> Approve
                </button>
              </form>
              <form action={updateQuotationStatus}>
                <input type="hidden" name="id" value={quote.id} />
                <input type="hidden" name="status" value="Rejected" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 bg-pastel-red text-pastel-red-ink hover:bg-[#FAD9D5] text-sm font-bold rounded-xl px-4 py-2.5 transition"
                >
                  <XCircle size={15} /> Reject
                </button>
              </form>
            </>
          )}
          {canConvert && (
            <form action={convertQuotationToOrder}>
              <input type="hidden" name="id" value={quote.id} />
              <button
                type="submit"
                className="inline-flex items-center gap-2 bg-brand-black text-white text-sm font-bold rounded-xl px-4 py-2.5 shadow-pill hover:bg-ink-800 transition"
              >
                <ArrowRightCircle size={15} /> Convert to sales order
              </button>
            </form>
          )}
          {linkedOrder && (
            <Link href={`/sales/${linkedOrder.id}`} className={btnSecondary}>
              <Receipt size={15} /> Order {linkedOrder.number} →
            </Link>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Items */}
        <Card className="xl:col-span-2">
          <TableWrap>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th className="text-right">Qty</Th>
                <Th className="text-right">Rate</Th>
                <Th className="text-right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {quote.items.map((item) => (
                <tr key={item.id}>
                  <Td>
                    <span className="font-semibold">{item.product.name}</span>
                    <span className="block text-[11px] text-ink-500">{item.product.sku}</span>
                  </Td>
                  <Td className="text-right">{item.qty}</Td>
                  <Td className="text-right">{formatCurrency(item.price)}</Td>
                  <Td className="text-right font-semibold">{formatCurrency(item.total)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="px-5 py-4 border-t border-line space-y-1.5 text-sm max-w-sm ml-auto">
            <p className="flex justify-between text-ink-600">
              <span>Subtotal</span>
              <span>{formatCurrency(quote.subtotal)}</span>
            </p>
            <p className="flex justify-between text-ink-600">
              <span>Discount</span>
              <span>−{formatCurrency(quote.discount)}</span>
            </p>
            <p className="flex justify-between text-ink-600">
              <span>GST</span>
              <span>{formatCurrency(quote.tax)}</span>
            </p>
            <p className="flex justify-between text-base font-extrabold border-t border-line pt-2">
              <span>Total</span>
              <span>{formatCurrency(quote.total)}</span>
            </p>
          </div>
        </Card>

        {/* Customer + terms */}
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink-400">
              Customer
            </h3>
            <p className="mt-2 font-bold text-ink-900">{quote.customer.name}</p>
            {quote.customer.phone && <p className="text-sm text-ink-600 mt-1">{quote.customer.phone}</p>}
            {quote.customer.email && <p className="text-sm text-ink-600">{quote.customer.email}</p>}
            {quote.customer.gstin && (
              <p className="text-xs text-ink-500 mt-2">GSTIN · {quote.customer.gstin}</p>
            )}
            {quote.customer.address && (
              <p className="text-xs text-ink-500 mt-1">{quote.customer.address}</p>
            )}
          </Card>
          <Card className="p-5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink-400">
              Terms & notes
            </h3>
            <p className="text-sm text-ink-700 mt-2">{quote.terms || "No terms specified."}</p>
            {quote.notes && <p className="text-xs text-ink-500 mt-2 border-t border-canvas pt-2">{quote.notes}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
