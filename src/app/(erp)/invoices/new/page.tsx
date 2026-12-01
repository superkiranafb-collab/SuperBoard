import Link from "next/link";
import { ArrowLeft, Receipt } from "lucide-react";
import { db } from "@/lib/db";
import { createInvoiceManual } from "@/lib/actions";
import { PageHeader, Card, Field, btnPrimary, btnSecondary, inputClass } from "@/components/ui";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const customers = await db.customer.findMany({
    orderBy: { name: "asc" },
    select: { id: true, shopName: true, name: true },
  });
  const defaultDue = new Date(Date.now() + 15 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Add Invoice"
        subtitle="Manual invoice for services or ad-hoc bills (order invoices are auto-generated)"
        action={
          <Link href="/invoices" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to invoices
          </Link>
        }
      />
      <Card className="p-6 max-w-2xl">
        <form action={createInvoiceManual} className="space-y-5">
          <Field label="Customer *">
            <select name="customerId" required className={inputClass}>
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shopName || c.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Amount (₹) *">
              <input name="amount" type="number" min="1" step="0.01" required placeholder="e.g. 45000" className={inputClass} />
            </Field>
            <Field label="Due date">
              <input name="dueDate" type="date" defaultValue={defaultDue} className={inputClass} />
            </Field>
          </div>
          <Field label="Notes (optional)">
            <input name="notes" placeholder="What is this invoice for?" className={inputClass} />
          </Field>
          <div className="flex gap-3 pt-1 border-t border-canvas">
            <Link href="/invoices" className={`${btnSecondary} mt-4`}>Cancel</Link>
            <button type="submit" className={`${btnPrimary} mt-4`}>
              <Receipt size={15} /> Save Invoice
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
