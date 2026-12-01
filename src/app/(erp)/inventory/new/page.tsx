import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { createProduct } from "@/lib/actions";
import { PageHeader, Card, Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard"); }
  const categories = await db.category.findMany({ orderBy: { name: "asc" } });

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Add product"
        subtitle="Create a new item in your inventory"
        action={
          <Link href="/inventory" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to inventory
          </Link>
        }
      />

      <Card className="p-6 max-w-3xl">
        <form action={createProduct} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Product name">
            <input name="name" required placeholder="e.g. Wireless Mouse" className={inputClass} />
          </Field>
          <Field label="SKU">
            <input name="sku" required placeholder="e.g. EL-001" className={inputClass} />
          </Field>
          <Field label="Category">
            <select name="categoryId" defaultValue="" className={inputClass}>
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit">
            <input name="unit" defaultValue="pcs" className={inputClass} />
          </Field>
          <Field label="Opening stock">
            <input name="stock" type="number" min="0" defaultValue="0" required className={inputClass} />
          </Field>
          <Field label="Reorder level">
            <input name="reorderLevel" type="number" min="0" defaultValue="10" required className={inputClass} />
          </Field>
          <Field label="Cost price (₹)">
            <input name="costPrice" type="number" min="0" step="0.01" required className={inputClass} />
          </Field>
          <Field label="Sale price (₹)">
            <input name="salePrice" type="number" min="0" step="0.01" required className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <textarea name="description" rows={3} className={inputClass} placeholder="Short description…" />
            </Field>
          </div>
          <div className="sm:col-span-2 flex gap-3 pt-2">
            <button type="submit" className={btnPrimary}>
              Save product
            </button>
            <Link href="/inventory" className={btnSecondary}>
              Cancel
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}
