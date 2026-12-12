"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, Truck } from "lucide-react";
import { createChallan } from "@/lib/actions";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";
import { cn } from "@/lib/utils";

export type ChallanProduct = { id: string; name: string; sku: string; unit: string };
export type ChallanCustomer = { id: string; name: string };
export type ChallanOrder = { id: string; number: string };
export type ChallanLine = { productId: string; qty: number; unit?: string };

export default function ChallanForm({
  customers,
  products,
  orders = [],
  initialLines,
  defaultOrderId,
  defaultCustomerId,
}: {
  customers: ChallanCustomer[];
  products: ChallanProduct[];
  orders?: ChallanOrder[];
  initialLines?: ChallanLine[];
  defaultOrderId?: string;
  defaultCustomerId?: string;
}) {
  const [lines, setLines] = useState<ChallanLine[]>(
    initialLines && initialLines.length > 0
      ? initialLines
      : [{ productId: products[0]?.id || "", qty: 1, unit: products[0]?.unit || "pcs" }]
  );
  const date = useMemo(() => new Date().toISOString().slice(0, 10), []);

  function updateLine(i: number, patch: Partial<ChallanLine>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function onProductChange(i: number, productId: string) {
    const p = products.find((x) => x.id === productId);
    updateLine(i, { productId, unit: p?.unit || "pcs" });
  }
  function addLine() {
    setLines((prev) => [...prev, { productId: products[0]?.id || "", qty: 1, unit: products[0]?.unit || "pcs" }]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  return (
    <form action={createChallan} className="space-y-5">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />

      {/* Party + transport */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <Field label="Customer *">
          <select name="customerId" required defaultValue={defaultCustomerId || ""} className={inputClass}>
            <option value="">Select customer…</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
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
        <Field label="Dispatch date">
          <input type="date" name="date" defaultValue={date} className={inputClass} />
        </Field>
        <Field label="Transporter">
          <input name="carrier" placeholder="e.g. VRL Logistics" className={inputClass} />
        </Field>
        <Field label="Vehicle number">
          <input name="vehicleNo" placeholder="e.g. GJ06 AB 1234" className={inputClass} />
        </Field>
        <Field label="Driver name">
          <input name="driverName" placeholder="e.g. Ramesh" className={inputClass} />
        </Field>
      </div>

      {/* Items */}
      <div className="rounded-2xl border border-slate-100 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]" role="region" aria-label="Editable delivery challan items; swipe horizontally on small screens" tabIndex={0}>
        <div className="grid min-w-[310px] grid-cols-[1fr_100px_90px_40px] gap-2 px-4 py-3 bg-canvas text-[11px] font-bold uppercase tracking-wider text-ink-500">
          <span>Product</span>
          <span>Qty</span>
          <span>Unit</span>
          <span></span>
        </div>
        {lines.map((line, i) => (
          <div
            key={i}
            className="grid min-w-[310px] grid-cols-[1fr_100px_90px_40px] gap-2 px-4 py-2.5 border-t border-slate-50 items-center"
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
            <input name={`unit_display_${i}`} value={line.unit || "pcs"} disabled className={cn(inputClass, "text-ink-500")} aria-label="Unit" />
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

      <Field label="Notes (optional)">
        <input name="notes" placeholder="Delivery instructions, gate pass no., receiver name…" className={inputClass} />
      </Field>

      <div className="flex gap-3 pt-1 border-t border-canvas">
        <a href="/challans" className={cn(btnSecondary, "mt-4")}>
          Cancel
        </a>
        <button type="submit" className={cn(btnPrimary, "mt-4")}>
          <Truck size={15} /> Save Challan
        </button>
      </div>
    </form>
  );
}
