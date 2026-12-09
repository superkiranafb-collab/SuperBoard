import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer, Banknote, Wallet } from "lucide-react";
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
  inputClass,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { createPayment, deleteInvoice, reversePayment } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const inv = await db.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      order: { include: { items: { include: { product: { select: { name: true, sku: true } } } } } },
      payments: { orderBy: { date: "desc" } },
    },
  });
  if (!inv) notFound();

  const balance = inv.amount - inv.paidAmount;
  const canDelete = inv.paidAmount === 0 && !inv.orderId;
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = inv.status !== "Paid" && inv.dueDate.getTime() < Date.now();

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title={inv.number}
        subtitle={`Invoice · ${inv.customer.shopName || inv.customer.name} · due ${formatDate(inv.dueDate)}${isOverdue ? " (overdue)" : ""}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/invoices" className={btnSecondary}>
              <ArrowLeft size={16} /> Invoices
            </Link>
            <Link href={`/invoices/${inv.id}/print`} className={btnPrimary}>
              <Printer size={15} /> Print
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left: source order items (if any) + payments history */}
        <div className="xl:col-span-2 space-y-4">
          {inv.order && (
            <Card>
              <div className="flex items-center justify-between p-5 pb-3">
                <h2 className="font-bold text-ink-900">Ordered items · {inv.order.number}</h2>
                <Link href={`/sales/${inv.order.id}`} className="text-[12px] font-bold text-brand-emerald hover:underline">
                  Open order →
                </Link>
              </div>
              <TableWrap>
                <thead>
                  <tr><Th>Product</Th><Th>Qty</Th><Th>Rate</Th><Th className="text-right">Amount</Th><Th>Correction</Th></tr>
                </thead>
                <tbody>
                  {inv.order.items.map((it) => (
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
            </Card>
          )}

          <Card>
            <div className="flex items-center justify-between p-5 pb-3">
              <h2 className="font-bold text-ink-900">Payment history</h2>
              <span className="text-[11px] text-ink-500">{inv.payments.length} payment{inv.payments.length === 1 ? "" : "s"}</span>
            </div>
            <TableWrap>
              <thead>
                <tr><Th>Number</Th><Th>Date</Th><Th>Method</Th><Th>Reference</Th><Th className="text-right">Amount</Th><Th>Correction</Th></tr>
              </thead>
              <tbody>
                {inv.payments.map((p) => (
                  <tr key={p.id} className="hover:bg-canvas/60">
                    <Td className="font-mono text-[12px] font-bold">{p.number}</Td>
                    <Td className="text-ink-500">{formatDate(p.date)}</Td>
                    <Td>{p.method}</Td>
                    <Td className="text-ink-500">{p.reference || "—"}</Td>
                    <Td className="text-right font-bold">{formatCurrency(p.amount)}</Td>
                    <Td>{p.amount>0 && ["Admin","Manager","Accounts"].includes(_session.role) && (()=>{const reversed=inv.payments.filter(r=>r.reference===p.id&&r.amount<0).reduce((s,r)=>s-r.amount,0);const remaining=Math.max(0,p.amount-reversed);return remaining>0?<details><summary className="cursor-pointer text-xs text-brand-rose">Reverse…</summary><form action={reversePayment} className="min-w-52 space-y-2 py-2"><input type="hidden" name="paymentId" value={p.id}/><input type="hidden" name="requestId" value={randomUUID()}/><input type="hidden" name="date" value={new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})}/><input name="amount" type="number" min="0.01" max={remaining.toFixed(2)} step="0.01" defaultValue={remaining.toFixed(2)} required className={`${inputClass} text-right`}/><input name="reason" minLength={3} maxLength={1000} required placeholder="Reason for reversal" className={inputClass}/><button type="submit" className="rounded-lg bg-brand-rose px-3 py-2 text-xs font-bold text-white">Post reversal</button></form></details>:<span className="text-xs text-ink-400">Reversed</span>;})()}</Td>
                  </tr>
                ))}
                {inv.payments.length === 0 && (
                  <tr><Td colSpan={6} className="text-center text-ink-500 py-8">No payments recorded yet.</Td></tr>
                )}
              </tbody>
            </TableWrap>
          </Card>
        </div>

        {/* Right: summary + record payment */}
        <div className="space-y-4">
          <Card className="p-5 text-sm space-y-2">
            <h2 className="font-bold text-ink-900 !mb-3">Summary</h2>
            <p className="flex justify-between"><span className="text-ink-500">Amount</span><span className="font-semibold">{formatCurrency(inv.amount)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Paid</span><span className="font-semibold text-pastel-green-ink">{formatCurrency(inv.paidAmount)}</span></p>
            <p className="flex justify-between border-t border-line pt-2"><span className="font-bold">Balance</span><span className="font-extrabold">{formatCurrency(balance)}</span></p>
            <p className="flex justify-between items-center"><span className="text-ink-500">Status</span><StatusBadge status={inv.status} /></p>
            {canDelete && (
              <div className="pt-2 border-t border-canvas">
                <DeleteButton action={deleteInvoice} id={inv.id} label="Delete this invoice" />
              </div>
            )}
          </Card>

          {inv.status !== "Paid" && (
            <Card className="p-5">
              <h2 className="font-bold text-ink-900 flex items-center gap-2"><Wallet size={16} /> Record payment</h2>
              <form action={createPayment} className="mt-3 space-y-3">
                <input type="hidden" name="requestId" value={randomUUID()} />
                <input type="hidden" name="invoiceId" value={inv.id} />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-ink-400">Amount (₹)</label>
                    <input name="amount" type="number" min="0.01" step="0.01" required defaultValue={balance.toFixed(2)} className={`${inputClass} mt-1`} />
                  </div>
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-ink-400">Method</label>
                    <select name="method" required defaultValue="" className={`${inputClass} mt-1`}>
                      <option value="">Select method…</option>
                {["Cash", "UPI", "Bank Transfer", "Cheque"].map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-ink-400">Date</label>
                    <input name="date" type="date" defaultValue={today} className={`${inputClass} mt-1`} />
                  </div>
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-wide text-ink-400">Reference</label>
                    <input name="reference" placeholder="UTR / cheque no." className={`${inputClass} mt-1`} />
                  </div>
                </div>
                <input name="notes" placeholder="Note (optional)" className={inputClass} />
                <button type="submit" className={`${btnPrimary} w-full justify-center`}>
                  <Banknote size={15} /> Save payment
                </button>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
