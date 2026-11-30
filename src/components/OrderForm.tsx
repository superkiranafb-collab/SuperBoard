"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createOrder, createPurchase } from "@/lib/actions";
import { formatCurrency } from "@/lib/utils";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";

type ProductOpt = { id: string; name: string; sku: string; stock: number; price: number };
type PartyOpt = { id: string; name: string };

type Line = { productId: string; qty: number; price: number };

export default function OrderForm({
  mode,
  parties,
  products,
}: {
  mode: "sale" | "purchase";
  parties: PartyOpt[];
  products: ProductOpt[];
}) {
  const [lines, setLines] = useState<Line[]>([
    { productId: products[0]?.id || "", qty: 1, price: products[0]?.price || 0 },
  ]);
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(18);

  const subtotal = useMemo(
    () => lines.reduce((s, l) => s + l.qty * l.price, 0),
    [lines]
  );
  const discountAmt = (subtotal * discount) / 100;
  const taxAmt = ((subtotal - discountAmt) * tax) / 100;
  const total = subtotal - discountAmt + taxAmt;

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((prev) =>
      prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l))
    );
  }

  function onProductChange(i: number, productId: string) {
    const p = products.find((x) => x.id === productId);
    updateLine(i, { productId, price: p?.price || 0 });
  }

  function addLine() {
    const p = products[0];
    setLines((prev) => [
      ...prev,
      { productId: p?.id || "", qty: 1, price: p?.price || 0 },
    ]);
  }

  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  const action = mode === "sale" ? createOrder : createPurchase;
  const partyLabel = mode === "sale" ? "Customer" : "Supplier";
  const partyField = mode === "sale" ? "customerId" : "supplierId";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <Field label={partyLabel}>
          <select name={partyField} required className={inputClass}>
            <option value="">Select {partyLabel.toLowerCase()}…</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes (optional)">
          <input name="notes" placeholder="Anything to note…" className={inputClass} />
        </Field>
      </div>

      <div className="rounded-2xl border border-slate-100 overflow-hidden">
        <div className="grid grid-cols-[1fr_90px_110px_110px_40px] gap-2 px-4 py-3 bg-canvas text-[11px] font-bold uppercase tracking-wider text-ink-500">
          <span>Product</span>
          <span>Qty</span>
          <span>Price</span>
          <span className="text-right">Amount</span>
          <span></span>
        </div>
        {lines.map((line, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_90px_110px_110px_40px] gap-2 px-4 py-2.5 border-t border-slate-50 items-center"
          >
            <select
              value={line.productId}
              onChange={(e) => onProductChange(i, e.target.value)}
              className={inputClass}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) · stock {p.stock}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={line.qty}
              onChange={(e) => updateLine(i, { qty: Math.max(1, Number(e.target.value) || 1) })}
              className={inputClass}
            />
            <input
              type="number"
              min="0"
              step="0.01"
              value={line.price}
              onChange={(e) => updateLine(i, { price: Number(e.target.value) || 0 })}
              className={inputClass}
            />
            <span className="text-right font-semibold text-sm">
              {formatCurrency(line.qty * line.price)}
            </span>
            <button
              type="button"
              onClick={() => removeLine(i)}
              disabled={lines.length === 1}
              className="w-8 h-8 rounded-lg hover:bg-brand-rose/10 text-brand-rose flex items-center justify-center disabled:opacity-30"
              aria-label="Remove line"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <div className="px-4 py-3 border-t border-slate-100">
          <button type="button" onClick={addLine} className={btnSecondary}>
            <Plus size={15} /> Add line
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {mode === "sale" && (
          <>
            <Field label="Discount %">
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className={inputClass}
              />
            </Field>
            <Field label="Tax % (GST)">
              <input
                type="number"
                min="0"
                step="0.5"
                value={tax}
                onChange={(e) => setTax(Number(e.target.value) || 0)}
                className={inputClass}
              />
            </Field>
          </>
        )}
        <div className="rounded-2xl bg-canvas p-4 space-y-1.5 text-sm sm:col-span-1">
          <p className="flex justify-between">
            <span className="text-ink-500">Subtotal</span>
            <span className="font-semibold">{formatCurrency(subtotal)}</span>
          </p>
          {mode === "sale" && (
            <>
              <p className="flex justify-between">
                <span className="text-ink-500">Discount</span>
                <span className="font-semibold text-brand-emerald">
                  −{formatCurrency(discountAmt)}
                </span>
              </p>
              <p className="flex justify-between">
                <span className="text-ink-500">Tax</span>
                <span className="font-semibold">{formatCurrency(taxAmt)}</span>
              </p>
            </>
          )}
          <p className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <span className="font-bold">Total</span>
            <span className="font-extrabold">{formatCurrency(total)}</span>
          </p>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" className={btnPrimary}>
          {mode === "sale" ? "Create sales order" : "Create purchase order"}
        </button>
        <a href={mode === "sale" ? "/sales" : "/purchases"} className={btnSecondary}>
          Cancel
        </a>
      </div>
    </form>
  );
}
