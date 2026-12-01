import Link from "next/link";
import { Plus, Pencil, Search } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatNumber } from "@/lib/utils";
import {
  PageHeader,
  Card,
  Badge,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
  inputClass,
  btnSecondary,
  Field,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { deleteProduct, createCategory, deleteCategory } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard"); }
  const { q, category, stock } = await searchParams;

  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { sku: { contains: q, mode: "insensitive" } },
    ];
  }
  if (category) where.categoryId = category;

  const products = await db.product.findMany({
    where,
    include: { category: true },
    orderBy: { name: "asc" },
  });
  const categories = await db.category.findMany({ orderBy: { name: "asc" } });

  const filtered = products.filter((p) => {
    if (stock === "low") return p.stock <= p.reorderLevel;
    if (stock === "out") return p.stock === 0;
    if (stock === "ok") return p.stock > p.reorderLevel;
    return true;
  });

  const totalValue = filtered.reduce((s, p) => s + p.stock * p.costPrice, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Inventory"
        subtitle={`${filtered.length} products · stock value ${formatCurrency(totalValue)}`}
        action={
          <NewButton href="/inventory/new">
            <Plus size={16} /> Add product
          </NewButton>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          {/* Filters */}
          <Card className="p-4">
            <form className="flex flex-wrap gap-3 items-end">
              <div className="relative flex-1 min-w-[200px]">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                />
                <input
                  name="q"
                  defaultValue={q || ""}
                  placeholder="Search by name or SKU…"
                  className={`${inputClass} pl-10`}
                />
              </div>
              <select name="category" defaultValue={category || ""} className={inputClass + " w-auto"}>
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select name="stock" defaultValue={stock || ""} className={inputClass + " w-auto"}>
                <option value="">All stock</option>
                <option value="ok">In stock</option>
                <option value="low">Low stock</option>
                <option value="out">Out of stock</option>
              </select>
              <button type="submit" className={btnSecondary}>
                Filter
              </button>
            </form>
          </Card>

          <Card>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Product</Th>
                  <Th>Category</Th>
                  <Th>Stock</Th>
                  <Th>Cost</Th>
                  <Th>Price</Th>
                  <Th>Margin</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const margin =
                    p.salePrice > 0
                      ? ((p.salePrice - p.costPrice) / p.salePrice) * 100
                      : 0;
                  const low = p.stock <= p.reorderLevel;
                  return (
                    <tr key={p.id} className="hover:bg-canvas/60">
                      <Td>
                        <p className="font-semibold text-ink-900">{p.name}</p>
                        <p className="text-xs text-ink-500">
                          {p.sku} · per {p.unit}
                        </p>
                      </Td>
                      <Td>
                        <Badge tone="blue">{p.category?.name || "—"}</Badge>
                      </Td>
                      <Td>
                        <span className={low ? "font-bold text-brand-amber" : "font-semibold"}>
                          {formatNumber(p.stock)}
                        </span>
                      </Td>
                      <Td>{formatCurrency(p.costPrice)}</Td>
                      <Td className="font-semibold">{formatCurrency(p.salePrice)}</Td>
                      <Td>{margin.toFixed(0)}%</Td>
                      <Td>
                        {p.stock === 0 ? (
                          <Badge tone="rose">Out</Badge>
                        ) : low ? (
                          <Badge tone="amber">Low</Badge>
                        ) : (
                          <Badge tone="emerald">In stock</Badge>
                        )}
                      </Td>
                      <Td>
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/inventory/${p.id}/edit`}
                            className="w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 flex items-center justify-center text-ink-600"
                            title="Edit"
                          >
                            <Pencil size={14} />
                          </Link>
                          <DeleteButton action={deleteProduct} id={p.id} label="Delete product" />
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
            {filtered.length === 0 && (
              <EmptyState
                title="No products found"
                description="Try a different search, or add your first product."
                action={
                  <NewButton href="/inventory/new">
                    <Plus size={16} /> Add product
                  </NewButton>
                }
              />
            )}
          </Card>
        </div>

        {/* Categories panel */}
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-ink-900 mb-4">Categories</h2>
            <ul className="space-y-2 mb-5">
              {categories.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between rounded-xl bg-canvas px-3.5 py-2.5"
                >
                  <span className="text-sm font-medium text-ink-800">{c.name}</span>
                  <DeleteButton action={deleteCategory} id={c.id} label="Delete category" />
                </li>
              ))}
              {categories.length === 0 && (
                <li className="text-sm text-ink-500">No categories yet.</li>
              )}
            </ul>
            <form action={createCategory} className="space-y-3 border-t border-slate-100 pt-4">
              <Field label="New category">
                <input name="name" required placeholder="e.g. Electronics" className={inputClass} />
              </Field>
              <button type="submit" className={btnSecondary + " w-full"}>
                <Plus size={15} /> Add category
              </button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
