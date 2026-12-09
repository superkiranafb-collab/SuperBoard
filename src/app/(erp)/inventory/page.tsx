import {randomUUID} from "node:crypto";
import Link from "next/link";
import { Plus, Pencil, Search, Package } from "lucide-react";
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
import { deleteProduct, createCategory, deleteCategory, adjustInventory } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { resolveImageUrl } from "@/lib/resolve-image";

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; stock?: string }>;
}) {
  const _session = await getSession(); if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard");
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

  // Resolve product images (signed URLs for stored keys; pass-through for http URLs)
  const imageUrls = new Map<string, string | null>();
  await Promise.all(
    products.map(async (p) => {
      imageUrls.set(p.id, await resolveImageUrl(p.imageUrl));
    })
  );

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
                        <div className="flex items-center gap-3">
                          {imageUrls.get(p.id) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={imageUrls.get(p.id)!}
                              alt={p.name}
                              className="w-11 h-11 rounded-xl object-cover border border-line bg-white shrink-0"
                            />
                          ) : (
                            <span className="w-11 h-11 rounded-xl bg-canvas text-ink-300 border border-line flex items-center justify-center shrink-0">
                              <Package size={18} />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-ink-900 leading-snug">
                              {p.name}
                              {!p.active && (
                                <span className="ml-1.5 align-middle text-[9px] font-extrabold uppercase tracking-wide text-ink-400 bg-canvas rounded px-1.5 py-0.5">
                                  Inactive
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-ink-500">
                              {p.sku} · per {p.unit} · GST {p.gstRate}%
                            </p>
                          </div>
                        </div>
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
                          { ["Admin","Manager","Inventory"].includes(_session.role) && <details className="relative">
                            <summary className="list-none cursor-pointer rounded-lg bg-canvas px-2 py-1.5 text-xs font-bold">Adjust</summary>
                            <form action={adjustInventory} className="absolute right-0 z-20 mt-2 w-64 space-y-2 rounded-xl border border-line bg-white p-3 shadow-xl">
                              <input type="hidden" name="requestId" value={randomUUID()} /><input type="hidden" name="productId" value={p.id}/>
                              <p className="text-xs font-bold">Current stock: {p.stock} {p.unit}</p>
                              <input name="delta" type="number" step="1" required placeholder="Signed change (+/-)" className={inputClass}/>
                              <select name="reason" required defaultValue="" className={inputClass}><option value="">Reason…</option>{["Count correction","Damage/write-off","Opening balance correction"].map(x=><option key={x}>{x}</option>)}</select>
                              <input name="note" required minLength={3} maxLength={1000} placeholder="Explanation / reference" className={inputClass}/>
                              <button type="submit" className={btnSecondary+" w-full justify-center"}>Post adjustment</button>
                            </form>
                          </details>}
                          <DeleteButton action={deleteProduct} id={p.id} label="Archive product" />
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
