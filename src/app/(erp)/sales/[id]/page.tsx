import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  TableWrap,
  Th,
  Td,
  inputClass,
  btnPrimary,
  btnSecondary,
  btnDanger,
} from "@/components/ui";
import PrintButton from "@/components/PrintButton";
import DeleteButton from "@/components/DeleteButton";
import { updateOrderStatus, deleteOrder, recordPayment } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const NEXT_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard"); }
  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    include: {
      customer: true,
      salesman: true,
      items: { include: { product: true } },
      invoice: true,
    },
  });
  if (!order) notFound();

  const settings = await db.setting.findMany();
  const s = Object.fromEntries(settings.map((x) => [x.key, x.value]));

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title={`Order ${order.number}`}
        subtitle={`${formatDate(order.date)} · ${order.customer.name}`}
        action={
          <>
            <PrintButton />
            <Link href="/sales" className={btnSecondary}>
              <ArrowLeft size={16} /> All orders
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          {/* Items */}
          <Card>
            <div className="flex items-center justify-between p-5 pb-3">
              <h2 className="font-bold text-ink-900">Order items</h2>
              <StatusBadge status={order.status} />
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Product</Th>
                  <Th>Qty</Th>
                  <Th>Price</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((it) => (
                  <tr key={it.id}>
                    <Td>
                      <p className="font-semibold">{it.product.name}</p>
                      <p className="text-xs text-ink-500">{it.product.sku}</p>
                    </Td>
                    <Td>{it.qty}</Td>
                    <Td>{formatCurrency(it.price)}</Td>
                    <Td className="text-right font-semibold">
                      {formatCurrency(it.total)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="p-5 space-y-1.5 text-sm border-t border-slate-100">
              <p className="flex justify-between">
                <span className="text-ink-500">Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </p>
              <p className="flex justify-between">
                <span className="text-ink-500">Discount</span>
                <span>−{formatCurrency(order.discount)}</span>
              </p>
              <p className="flex justify-between">
                <span className="text-ink-500">Tax (GST)</span>
                <span>{formatCurrency(order.tax)}</span>
              </p>
              <p className="flex justify-between text-base font-extrabold border-t border-slate-100 pt-2">
                <span>Total</span>
                <span>{formatCurrency(order.total)}</span>
              </p>
              {order.notes && (
                <p className="text-xs text-ink-500 pt-2">Notes: {order.notes}</p>
              )}
            </div>
          </Card>

          {/* Order details */}
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 mb-3">Order details</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Salesman</p>
                <p className="font-semibold mt-0.5">{order.salesman?.name || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Order Date</p>
                <p className="font-semibold mt-0.5">{formatDate(order.date)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Expected Delivery</p>
                <p className="font-semibold mt-0.5">{order.expectedDelivery ? formatDate(order.expectedDelivery) : "—"}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Payment Status</p>
                <div className="mt-1"><StatusBadge status={order.paymentStatus} /></div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Payment Method</p>
                <p className="font-semibold mt-0.5">{order.paymentMethod || "—"}</p>
              </div>
            </div>
          </Card>

          {/* Customer */}
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 mb-3">Bill to</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <p>
                <span className="text-ink-500">Name:</span>{" "}
                <span className="font-semibold">{order.customer.name}</span>
              </p>
              <p>
                <span className="text-ink-500">Phone:</span> {order.customer.phone || "—"}
              </p>
              <p>
                <span className="text-ink-500">Email:</span> {order.customer.email || "—"}
              </p>
              <p>
                <span className="text-ink-500">City:</span> {order.customer.city || "—"}
              </p>
              <p className="sm:col-span-2">
                <span className="text-ink-500">Address:</span> {order.customer.address || "—"}
              </p>
              <p>
                <span className="text-ink-500">GSTIN:</span> {order.customer.gstin || "—"}
              </p>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {/* Invoice */}
          {order.invoice && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-ink-900">Invoice {order.invoice.number}</h2>
                <StatusBadge status={order.invoice.status} />
              </div>
              <div className="space-y-1.5 text-sm mb-4">
                <p className="flex justify-between">
                  <span className="text-ink-500">Amount</span>
                  <span className="font-semibold">{formatCurrency(order.invoice.amount)}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-ink-500">Paid</span>
                  <span className="font-semibold text-brand-emerald">
                    {formatCurrency(order.invoice.paidAmount)}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-ink-500">Balance</span>
                  <span className="font-bold">
                    {formatCurrency(order.invoice.amount - order.invoice.paidAmount)}
                  </span>
                </p>
                <p className="flex justify-between">
                  <span className="text-ink-500">Due date</span>
                  <span>{formatDate(order.invoice.dueDate)}</span>
                </p>
              </div>
              {order.invoice.status !== "Paid" && (
                <form action={recordPayment} className="flex gap-2">
                <input type="hidden" name="requestId" value={randomUUID()} />
                  <select name="method" required aria-label="Collection method" className="rounded-lg border border-slate-200 px-2 text-sm">
                    <option value="">Method…</option>
                    {["Cash", "UPI", "Bank Transfer", "Cheque"].map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <input type="hidden" name="invoiceId" value={order.invoice.id} />
                  <input
                    name="amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="Amount received (₹)"
                    className={inputClass}
                  />
                  <button type="submit" className={btnPrimary + " shrink-0"}>
                    Record
                  </button>
                </form>
              )}
            </Card>
          )}

          {/* Status */}
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 mb-3">Update status</h2>
            <form action={updateOrderStatus} className="flex gap-2">
              <input type="hidden" name="id" value={order.id} />
              <select name="status" defaultValue={order.status} className={inputClass}>
                {NEXT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <button type="submit" className={btnPrimary + " shrink-0"}>
                Update
              </button>
            </form>
            <p className="text-xs text-ink-500 mt-2">
              Cancelling an order restores its stock.
            </p>
          </Card>

          {/* Danger zone */}
          <Card className="p-5 border-brand-rose/20">
            <h2 className="font-bold text-brand-rose mb-2">Danger zone</h2>
            <p className="text-xs text-ink-500 mb-3">
              Deleting restores stock and removes the order permanently.
            </p>
            <DeleteButton action={deleteOrder} id={order.id} label="Delete order" />
          </Card>

          {/* Company footer for print */}
          <div className="hidden print:block text-xs text-ink-500">
            <p className="font-bold">{(s.company_name || "SuperGate").replace(/tajnova/ig, "SuperGate")}</p>
            <p>{s.company_address || ""}</p>
            <p>{s.company_phone || ""} · {s.company_email || ""}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
