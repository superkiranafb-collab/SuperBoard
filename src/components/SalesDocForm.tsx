"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, FileSignature, Undo2 } from "lucide-react";
import { createProforma, createReturn } from "@/lib/actions";
import { formatCurrency } from "@/lib/utils";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";
import { cn } from "@/lib/utils";

export type ProductOpt = { id: string; name: string; sku: string; price: number; unit?: string };
export type CustomerOpt = { id: string; name: string };
export type OrderOpt = { id: string; number: string };
export type Line = { productId: string; qty: number; price: number };

/**
 * Shared sales-document form — used for both Proforma and Sales Return
 * (the two line-item documents of the Orders section).
 */
export default function SalesDocForm({
  mode,
  customers,
  products,
  orders = [],
  initialLines,
  defaultOrderId,
}: {
  mode: "proforma" | "return";
  customers: CustomerOpt[];
  products: ProductOpt[];
  orders?: OrderOpt[];
  initialLines?: Line[];
  defaultOrderId?: string;
}) {
  const isReturn = mode === "return";
  const action = isReturn ? createReturn : createProforma;

  const [lines, setLines] = useState<Line[]>(
    initialLines && initialLines.length > 0
      ? initialLines
      : [{ productId: products[0]?.id || "", qty: 1, price: products[0]?.price || 0 }]
  );
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(18);
  const [date] = useState(() => new Date().toISOString().slice(0, 10));

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.qty * l.price, 0), [lines]);
  const discountAmt = (subtotal * discount) / 100;
  const taxAmt = ((subtotal - discountAmt) * tax) / 100;
  const total = subtotal - discountAmt + taxAmt;

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function onProductChange(i: number, productId: string) {
    const p = products.find((x) => x.id === productId);
    updateLine(i, { productId, price: p?.price || 0 });
  }
  function addLine() {
    setLines((prev) => [...prev, { productId: products[0]?.id || "", qty: 1, price: products[0]?.price || 0 }]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  const Icon = isReturn ? Undo2 : FileSignature;
  const submitLabel = isReturn ? "Save Sales Return" : "Save Proforma";
  const cancelHref = isReturn ? "/returns" : "/proforma";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />

      {/* Customer + document meta */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <Field label="Customer *">
          <select name="customerId" required className={inputClass}>
            <option value="">Select customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={isReturn ? "Return date" : "Proforma date"}>
          <input type="date" name="date" defaultValue={date} className={inputClass} />
        </Field>
        {isReturn ? (
          <>
            <Field label="Linked order (optional)">
              <select name="orderId" defaultValue={defaultOrderId || ""} className={inputClass}>
                <option value="">No linked order</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.number}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reason">
              <select name="reason" defaultValue="Damaged" className={inputClass}>
                {["Damaged", "Wrong item", "Expired", "Short shipment", "Quality issue", "Order cancelled", "Other"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <Field label="Valid until">
            <input name="validUntil" type="date" className={inputClass} />
          </Field>
        )}
      </div>

      {/* Line items */}
      <div className="rounded-2xl border border-slate-100 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]" role="region" aria-label="Editable document items; swipe horizontally on small screens" tabIndex={0}>
        <div className="grid min-w-[380px] grid-cols-[1fr_80px_110px_110px_40px] gap-2 px-4 py-3 bg-canvas text-[11px] font-bold uppercase tracking-wider text-ink-500">
          <span>Product</span>
          <span>Qty</span>
          <span>Rate</span>
          <span className="text-right">Amount</span>
          <span></span>
        </div>
        {lines.map((line, i) => (
          <div
            key={i}
            className="grid min-w-[380px] grid-cols-[1fr_80px_110px_110px_40px] gap-2 px-4 py-2.5 border-t border-slate-50 items-center"
          >
            <select value={line.productId} onChange={(e) => onProductChange(i, e.target.value)} className={inputClass}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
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
            <span className="text-right font-semibold text-sm">{formatCurrency(line.qty * line.price)}</span>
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

      {/* Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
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
        <Field label="GST %">
          <input
            type="number"
            min="0"
            step="0.5"
            value={tax}
            onChange={(e) => setTax(Number(e.target.value) || 0)}
            className={inputClass}
          />
        </Field>
        <div className="rounded-2xl bg-canvas p-4 space-y-1.5 text-sm">
          <p className="flex justify-between">
            <span className="text-ink-500">Subtotal</span>
            <span className="font-semibold">{formatCurrency(subtotal)}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-ink-500">Discount</span>
            <span className="font-semibold text-brand-emerald">−{formatCurrency(discountAmt)}</span>
          </p>
          <p className="flex justify-between">
            <span className="text-ink-500">GST</span>
            <span className="font-semibold">{formatCurrency(taxAmt)}</span>
          </p>
          <p className="flex justify-between border-t border-slate-200 pt-2 text-base">
            <span className="font-bold">Total</span>
            <span className="font-extrabold">{formatCurrency(total)}</span>
          </p>
        </div>
      </div>

      {isReturn ? (
        <Field label="Notes (optional)">
          <input name="notes" placeholder="Condition of returned goods, credit note reference…" className={inputClass} />
        </Field>
      ) : (
        <>
          <Field label="Terms (optional)">
            <input name="terms" placeholder="e.g. 50% advance, balance on delivery" className={inputClass} />
          </Field>
          <Field label="Notes (optional)">
            <input name="notes" placeholder="Internal notes…" className={inputClass} />
          </Field>
        </>
      )}

      <div className="flex gap-3 pt-1 border-t border-canvas">
        <a href={cancelHref} className={cn(btnSecondary, "mt-4")}>
          Cancel
        </a>
        <button type="submit" className={cn(btnPrimary, "mt-4")}>
          <Icon size={15} /> {submitLabel}
        </button>
      </div>
    </form>
  );
}
