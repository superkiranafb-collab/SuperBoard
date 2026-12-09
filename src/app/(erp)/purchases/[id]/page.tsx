import {purchaseLine} from "@/lib/golden-grain/purchase-math";
import {randomUUID} from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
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
import { deletePurchase, updatePurchaseStatus, recordSupplierPayment } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard");

  const { id } = await params;
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: true,
      payments: {orderBy:{date:"desc"}},
      items: { include: { product: { select: { name: true, sku: true, unit: true } } } },
    },
  });
  if (!po) notFound();

  const line = po.items.map((it) => {
    return {...it,...purchaseLine(it.qty,it.price,it.discountPct,it.taxPct,it.cessPct)};
  });
  const subtotal = line.reduce((s, l) => s + l.taxable, 0);
  const supplierLines = [
    po.supplier.address ? `${po.supplier.address}${po.supplier.city ? `, ${po.supplier.city}` : ""}` : po.supplier.city || undefined,
    po.supplier.phone ? `Phone: ${po.supplier.phone}` : undefined,
    po.supplier.gstin ? `GSTIN: ${po.supplier.gstin}` : undefined,
  ].filter(Boolean) as string[];

  return (
    <div>
      <PageHeader
        eyebrow="Procurement"
        title={po.number}
        subtitle={`Purchase bill${po.billNumber ? ` #${po.billNumber}` : ""} · ${po.supplier.name} · ${formatDate(po.billDate || po.date)}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/purchases" className={btnSecondary}>
              <ArrowLeft size={16} /> Purchases
            </Link>
            <Link href={`/purchases/${po.id}/print`} className={btnPrimary}>
              <Printer size={15} /> Print bill
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left: bill meta + items */}
        <div className="xl:col-span-2 space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-ink-900">Bill &amp; supplier</h2>
            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-[12px]">
              <div><p className="text-ink-400 font-semibold">Bill Number</p><p className="font-bold">{po.billNumber || "—"}</p></div>
              <div><p className="text-ink-400 font-semibold">Bill Date</p><p className="font-bold">{po.billDate ? formatDate(po.billDate) : "—"}{po.billTime ? ` · ${po.billTime}` : ""}</p></div>
              <div><p className="text-ink-400 font-semibold">PO No. / Date</p><p className="font-bold">{po.supplierPoNo || "—"}{po.supplierPoDate ? ` · ${formatDate(po.supplierPoDate)}` : ""}</p></div>
              <div><p className="text-ink-400 font-semibold">E-Way Bill No.</p><p className="font-bold">{po.ewayBillNo || "—"}</p></div>
              <div><p className="text-ink-400 font-semibold">Payment Terms</p><p className="font-bold">{po.paymentTerms || "—"}</p></div>
              <div><p className="text-ink-400 font-semibold">Due Date</p><p className="font-bold">{po.dueDate ? formatDate(po.dueDate) : "—"}</p></div>
              <div><p className="text-ink-400 font-semibold">State of Supply</p><p className="font-bold">{po.stateOfSupply || "—"}</p></div>
              <div><p className="text-ink-400 font-semibold">Reverse Charge</p><p className="font-bold">{po.reverseCharge ? "YES (RCM)" : "No"}</p></div>
            </div>
            <div className="mt-3 pt-3 border-t border-canvas text-[12px]">
              <p className="text-ink-400 font-semibold">Supplier</p>
              <p className="font-bold">{po.supplier.name}</p>
              {supplierLines.map((l, i) => (
                <p key={i} className="text-ink-500">{l}</p>
              ))}
            </div>
          </Card>

          <Card>
            <div className="p-5 pb-3 flex items-center justify-between">
              <h2 className="font-bold text-ink-900">Items ({po.items.length})</h2>
              <span className="text-[11px] text-ink-500">{po.items.reduce((s, i) => s + i.qty, 0)} qty</span>
            </div>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Batch</Th>
                  <Th>Exp.</Th>
                  <Th className="text-right">Qty</Th>
                  <Th className="text-right">Rate</Th>
                  <Th>Tax</Th>
                  <Th className="text-right">Amount</Th>
                </tr>
              </thead>
              <tbody>
                {line.map((it) => (
                  <tr key={it.id}>
                    <Td>
                      <span className="font-semibold">{it.product.name}</span>
                      <span className="block text-[10px] text-ink-400 font-mono">{it.product.sku}</span>
                      {it.freeQty > 0 && <span className="block text-[10px] text-ink-500">Free: {it.freeQty}</span>}
                    </Td>
                    <Td className="text-ink-500">{it.batchNo || "—"}</Td>
                    <Td className="text-ink-500">{it.expDate ? formatDate(it.expDate) : "—"}</Td>
                    <Td className="text-right">{it.qty} {it.unit || it.product.unit}</Td>
                    <Td className="text-right">{formatCurrency(it.price)}</Td>
                    <Td className="text-ink-500">{it.taxLabel}{it.cessPct > 0 ? ` +${it.cessPct}% cess` : ""}</Td>
                    <Td className="text-right font-bold">{formatCurrency(it.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>

          {(po.transportName || po.vehicleNo || po.deliveryLocation || po.terms || po.notes) && (
            <Card className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-[12px]">
              {(po.transportName || po.vehicleNo || po.deliveryLocation) && (
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Transport</h3>
                  <div className="mt-1.5 space-y-0.5 text-ink-600">
                    {po.transportName && <p>Transport: {po.transportName}</p>}
                    {po.vehicleNo && <p>Vehicle No.: {po.vehicleNo}</p>}
                    {po.deliveryDate && <p>Delivery: {formatDate(po.deliveryDate)}</p>}
                    {po.deliveryLocation && <p>Location: {po.deliveryLocation}</p>}
                  </div>
                </div>
              )}
              {po.terms && (
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">{po.termsTitle || "Terms & Conditions"}</h3>
                  <p className="mt-1.5 text-ink-600 whitespace-pre-line leading-snug">{po.terms}</p>
                </div>
              )}
              {po.notes && (
                <div className="md:col-span-2">
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Notes</h3>
                  <p className="mt-1.5 text-ink-600 whitespace-pre-line leading-snug">{po.notes}</p>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right: totals + actions */}
        <div className="space-y-4">
          <Card className="p-5 text-sm space-y-1.5">
            <h2 className="font-bold text-ink-900 !mb-3">Bill summary</h2>
            <p className="flex justify-between"><span className="text-ink-500">Taxable value</span><span className="font-semibold tabular-nums">{formatCurrency(subtotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">GST</span><span className="font-semibold tabular-nums">{formatCurrency(po.taxTotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Cess</span><span className="font-semibold tabular-nums">{formatCurrency(po.cessTotal)}</span></p>
            {po.discountAmt > 0 && <p className="flex justify-between"><span className="text-ink-500">Discount ({po.discountPct}%)</span><span className="font-semibold text-brand-emerald tabular-nums">−{formatCurrency(po.discountAmt)}</span></p>}
            <p className="flex justify-between"><span className="text-ink-500">Round off</span><span className="font-semibold tabular-nums">{po.roundOff >= 0 ? "+" : "−"}{formatCurrency(Math.abs(po.roundOff))}</span></p>
            <p className="flex justify-between border-t border-line pt-2"><span className="font-bold">Total</span><span className="font-extrabold tabular-nums">{formatCurrency(po.total)}</span></p>
            <p className="flex justify-between items-center pt-1"><span className="text-ink-500">Status</span><StatusBadge status={po.status} /></p>
            {po.paymentType && <p className="flex justify-between"><span className="text-ink-500">Payment Type</span><span className="font-semibold">{po.paymentType}{po.referenceNo ? ` · ${po.referenceNo}` : ""}</span></p>}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="font-bold text-ink-900">Actions</h2>
            {po.status === "Ordered" && (
              <form action={updatePurchaseStatus}>
                <input type="hidden" name="id" value={po.id} />
                <input type="hidden" name="status" value="Received" />
                <button type="submit" className="w-full inline-flex items-center justify-center gap-2 text-sm font-bold bg-brand-emerald/10 text-brand-emerald hover:bg-brand-emerald/20 rounded-xl px-4 py-3 transition">
                  ✓ Mark received (adds stock)
                </button>
              </form>
            )}
            {po.status === "Ordered" && (
              <form action={updatePurchaseStatus}>
                <input type="hidden" name="id" value={po.id} />
                <input type="hidden" name="status" value="Cancelled" />
                <button type="submit" className="w-full inline-flex items-center justify-center gap-2 text-sm font-bold bg-brand-rose/10 text-brand-rose hover:bg-brand-rose/20 rounded-xl px-4 py-3 transition">
                  Cancel purchase
                </button>
              </form>
            )}
            <p className="text-sm">Paid {formatCurrency(po.paidAmount)} · Outstanding {formatCurrency(Math.max(0,po.total-po.paidAmount))}</p>
            {po.status!=="Cancelled" && po.total>po.paidAmount && ["Admin","Manager","Accounts"].includes(_session.role) && (
              <form action={recordSupplierPayment} className="space-y-3 border-t border-canvas pt-3">
                <h3 className="font-bold">Record supplier payment</h3>
                <input type="hidden" name="requestId" value={randomUUID()} />
                <input type="hidden" name="purchaseId" value={po.id} />
                <label className="block text-xs">Amount (₹)<input className="block w-full rounded-lg border p-2" name="amount" type="number" min="0.01" step="0.01" max={(po.total-po.paidAmount).toFixed(2)} required /></label>
                <label className="block text-xs">Method<select className="block w-full rounded-lg border p-2" name="method" defaultValue="" required><option value="">Select method…</option>{["Cash","UPI","Bank Transfer","Cheque","RTGS","NEFT"].map(m=><option key={m} value={m}>{m}</option>)}</select></label>
                <label className="block text-xs">Payment date<input className="block w-full rounded-lg border p-2" name="date" type="date" defaultValue={new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})} required /></label>
                <label className="block text-xs">Reference<input className="block w-full rounded-lg border p-2" name="reference" maxLength={200} /></label>
                <label className="block text-xs">Notes<input className="block w-full rounded-lg border p-2" name="notes" maxLength={2000} /></label>
                <button type="submit" className={btnPrimary}>Record payment</button>
              </form>
            )}
            {po.payments.map(p=><p key={p.id} className="text-xs">{formatDate(p.date)} · {p.method} · {formatCurrency(p.amount)} · {p.number}</p>)}
            {po.status!=="Received"&&po.paidAmount===0&&<DeleteButton action={deletePurchase} id={po.id} label="Delete this purchase bill" />}
          </Card>
        </div>
      </div>
    </div>
  );
}
