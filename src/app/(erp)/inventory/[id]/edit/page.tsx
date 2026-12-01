import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateProduct } from "@/lib/actions";
import { PageHeader, Card, Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard"); }
  const { id } = await params;
  const [product, categories] = await Promise.all([
    db.product.findUnique({ where: { id } }),
    db.category.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!product) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title={`Edit ${product.name}`}
        subtitle={`SKU ${product.sku}`}
        action={
          <Link href="/inventory" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to inventory
          </Link>
        }
      />

      <Card className="p-6 max-w-3xl">
        <form action={updateProduct} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <input type="hidden" name="id" value={product.id} />
          <Field label="Product name">
            <input name="name" required defaultValue={product.name} className={inputClass} />
          </Field>
          <Field label="SKU">
            <input name="sku" required defaultValue={product.sku} className={inputClass} />
          </Field>
          <Field label="Category">
            <select name="categoryId" defaultValue={product.categoryId || ""} className={inputClass}>
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit">
            <input name="unit" defaultValue={product.unit} className={inputClass} />
          </Field>
          <Field label="Stock">
            <input name="stock" type="number" min="0" defaultValue={product.stock} required className={inputClass} />
          </Field>
          <Field label="Reorder level">
            <input name="reorderLevel" type="number" min="0" defaultValue={product.reorderLevel} required className={inputClass} />
          </Field>
          <Field label="Cost price (₹)">
            <input name="costPrice" type="number" min="0" step="0.01" defaultValue={product.costPrice} required className={inputClass} />
          </Field>
          <Field label="Sale price (₹)">
            <input name="salePrice" type="number" min="0" step="0.01" defaultValue={product.salePrice} required className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <textarea name="description" rows={3} defaultValue={product.description || ""} className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2 flex gap-3 pt-2">
            <button type="submit" className={btnPrimary}>
              Save changes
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
