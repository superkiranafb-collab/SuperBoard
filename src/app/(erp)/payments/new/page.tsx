import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ArrowLeft, Banknote } from "lucide-react";
import { db } from "@/lib/db";
import { createPayment } from "@/lib/actions";
import { PageHeader, Card, Field, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { formatCurrency } from "@/lib/utils";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ invoiceId?: string }>;
}) {
  const _session = await getSession();
  if (!_session) redirect("/login");
  const paymentActor = await db.user.findUnique({where:{id:_session.id}});
  if (!paymentActor?.active || !["Admin","Manager","Accounts"].includes(paymentActor.role)) redirect("/dashboard");

  const { invoiceId } = await searchParams;
  const openInvoices = await db.invoice.findMany({
    where: { status: { not: "Paid" } },
    include: { customer: { select: { name: true, shopName: true } } },
    orderBy: { dueDate: "asc" },
  });
  const selected = invoiceId ? openInvoices.find((i) => i.id === invoiceId) : undefined;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Add Payment"
        subtitle="Record money received against an invoice — updates balance and status automatically"
        action={
          <Link href="/payments" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to payments
          </Link>
        }
      />
      <Card className="p-6 max-w-2xl">
        <form action={createPayment} className="space-y-5">
                <input type="hidden" name="requestId" value={randomUUID()} />
          <Field label="Invoice *">
            <select name="invoiceId" required defaultValue={selected?.id || ""} className={inputClass}>
              <option value="">Select an unpaid invoice…</option>
              {openInvoices.map((i) => {
                const balance = i.amount - i.paidAmount;
                return (
                  <option key={i.id} value={i.id}>
                    {i.number} · {i.customer.shopName || i.customer.name} · balance {formatCurrency(balance)}
                  </option>
                );
              })}
            </select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Amount (₹) *">
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                defaultValue={selected ? (selected.amount - selected.paidAmount).toFixed(2) : ""}
                className={inputClass}
              />
            </Field>
            <Field label="Method">
              <select name="method" required defaultValue="" className={inputClass}>
                <option value="">Select method…</option>
                {["Cash", "UPI", "Bank Transfer", "Cheque"].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Payment date">
              <input name="date" type="date" defaultValue={today} className={inputClass} />
            </Field>
            <Field label="Reference">
              <input name="reference" placeholder="UTR / cheque no / txn id" className={inputClass} />
            </Field>
          </div>
          <Field label="Notes (optional)">
            <input name="notes" placeholder="Collected by, location, split…" className={inputClass} />
          </Field>
          <div className="flex gap-3 pt-1 border-t border-canvas">
            <Link href="/payments" className={`${btnSecondary} mt-4`}>Cancel</Link>
            <button type="submit" className={`${btnPrimary} mt-4`}>
              <Banknote size={15} /> Save Payment
            </button>
          </div>
        </form>
        {openInvoices.length === 0 && (
          <p className="mt-4 text-[12px] text-ink-500">Every invoice is fully paid — nothing to collect right now.</p>
        )}
      </Card>
    </div>
  );
}
