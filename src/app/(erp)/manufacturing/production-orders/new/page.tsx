import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { createProductionOrder } from "@/lib/actions-mfg";
import { PageHeader, Card, Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewProductionOrderPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const [products, boms, salesOrders] = await Promise.all([
    db.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true },
    }),
    db.bom.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, code: true, productId: true, status: true },
    }),
    db.order.findMany({
      where: { status: { in: ["Pending", "Confirmed", "Shipped"] } },
      include: { customer: true },
      orderBy: { date: "desc" },
      take: 30,
    }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing"
        title="New production order"
        subtitle="Plan a batch against a BOM (and optionally a sales order)"
        action={
          <Link href="/manufacturing/production-orders" className={btnSecondary}>
            <ArrowLeft size={16} /> Back
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <form action={createProductionOrder} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Finished product *">
            <select name="productId" required className={inputClass}>
              <option value="">Select product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </Field>
          <Field label="BOM">
            <select name="bomId" className={inputClass}>
              <option value="">No BOM (manual issues)</option>
              {boms.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name} {b.status !== "Approved" ? "(draft)" : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity *">
            <input name="qty" type="number" min="0.01" step="0.01" required placeholder="100" className={inputClass} />
          </Field>
          <Field label="Work center">
            <input name="workCenter" placeholder="e.g. Mixing line 1" className={inputClass} />
          </Field>
          <Field label="Due date">
            <input name="dueDate" type="date" className={inputClass} />
          </Field>
          <Field label="Sales order (optional)">
            <select name="orderId" className={inputClass}>
              <option value="">Not linked to a sales order</option>
              {salesOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.number} · {o.customer.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <textarea name="notes" rows={2} placeholder="Batch notes, priority flags…" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2 flex gap-3">
            <button type="submit" className={btnPrimary}>
              Create production order
            </button>
            <Link href="/manufacturing/production-orders" className={btnSecondary}>
              Cancel
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}
