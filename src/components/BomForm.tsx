"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createBom } from "@/lib/actions-mfg";
import { formatCurrency } from "@/lib/utils";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";

type ProductOpt = { id: string; name: string; sku: string; costPrice: number };
type Component = { productId: string; qtyPerUnit: number; scrapPct: number };

export default function BomForm({
  products,
  components,
}: {
  products: ProductOpt[];
  components: ProductOpt[];
}) {
  const [lines, setLines] = useState<Component[]>(
    products.length > 0 && components.length > 0
      ? [{ productId: components[0].id, qtyPerUnit: 1, scrapPct: 0 }]
      : [{ productId: "", qtyPerUnit: 1, scrapPct: 0 }]
  );
  const [labor, setLabor] = useState(0);
  const [machine, setMachine] = useState(0);
  const [overhead, setOverhead] = useState(0);
  const [yieldQty, setYieldQty] = useState(1);

  const costOf = (id: string) => components.find((c) => c.id === id)?.costPrice || 0;
  const materialCost = useMemo(
    () => lines.reduce((s, l) => s + l.qtyPerUnit * (1 + l.scrapPct / 100) * costOf(l.productId), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines]
  );
  const totalCost = materialCost + labor + machine + overhead;
  const perUnit = yieldQty > 0 ? totalCost / yieldQty : totalCost;

  function updateLine(i: number, patch: Partial<Component>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setLines((prev) => [...prev, { productId: components[0]?.id || "", qtyPerUnit: 1, scrapPct: 0 }]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  return (
    <form action={createBom} className="space-y-5">
      <input type="hidden" name="components" value={JSON.stringify(lines.filter((l) => l.productId))} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <Field label="BOM name *">
          <input name="name" required placeholder="e.g. Standard Retail Crate mix" className={inputClass} />
        </Field>
        <Field label="Finished product *">
          <select name="productId" required className={inputClass}>
            <option value="">Select finished product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Yield qty (units this BOM produces)">
          <input
            type="number"
            name="yieldQty"
            min="0.01"
            step="0.01"
            value={yieldQty}
            onChange={(e) => setYieldQty(Number(e.target.value) || 1)}
            className={inputClass}
          />
        </Field>
        <Field label="Notes">
          <input name="notes" placeholder="Version notes, process ref…" className={inputClass} />
        </Field>
      </div>

      <div className="rounded-2xl border border-slate-100 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]" role="region" aria-label="Editable bill of materials; swipe horizontally on small screens" tabIndex={0}>
        <div className="grid min-w-[400px] grid-cols-[1fr_110px_100px_110px_40px] gap-2 px-4 py-3 bg-canvas text-[11px] font-bold uppercase tracking-wider text-ink-500">
          <span>Component (raw material)</span>
          <span>Qty / unit</span>
          <span>Scrap %</span>
          <span className="text-right">Cost</span>
          <span></span>
        </div>
        {lines.map((line, i) => (
          <div
            key={i}
            className="grid min-w-[400px] grid-cols-[1fr_110px_100px_110px_40px] gap-2 px-4 py-2.5 border-t border-slate-50 items-center"
          >
            <select
              value={line.productId}
              onChange={(e) => updateLine(i, { productId: e.target.value })}
              className={inputClass}
            >
              <option value="">Select component…</option>
              {components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.sku}) · ₹{c.costPrice}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              step="0.001"
              value={line.qtyPerUnit}
              onChange={(e) => updateLine(i, { qtyPerUnit: Number(e.target.value) || 0 })}
              className={inputClass}
            />
            <input
              type="number"
              min="0"
              step="0.5"
              value={line.scrapPct}
              onChange={(e) => updateLine(i, { scrapPct: Number(e.target.value) || 0 })}
              className={inputClass}
            />
            <span className="text-right font-semibold text-sm">
              {formatCurrency(line.qtyPerUnit * (1 + line.scrapPct / 100) * costOf(line.productId))}
            </span>
            <button
              type="button"
              onClick={() => removeLine(i)}
              disabled={lines.length === 1}
              className="w-8 h-8 rounded-lg hover:bg-brand-rose/10 text-brand-rose flex items-center justify-center disabled:opacity-30"
              aria-label="Remove component"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <div className="px-4 py-3 border-t border-slate-100">
          <button type="button" onClick={addLine} className={btnSecondary}>
            <Plus size={15} /> Add component
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-5">
        <Field label="Labor cost / batch">
          <input
            type="number"
            name="laborCost"
            min="0"
            step="0.01"
            value={labor}
            onChange={(e) => setLabor(Number(e.target.value) || 0)}
            className={inputClass}
          />
        </Field>
        <Field label="Machine cost / batch">
          <input
            type="number"
            name="machineCost"
            min="0"
            step="0.01"
            value={machine}
            onChange={(e) => setMachine(Number(e.target.value) || 0)}
            className={inputClass}
          />
        </Field>
        <Field label="Overhead / batch">
          <input
            type="number"
            name="overheadCost"
            min="0"
            step="0.01"
            value={overhead}
            onChange={(e) => setOverhead(Number(e.target.value) || 0)}
            className={inputClass}
          />
        </Field>
        <div className="rounded-2xl bg-canvas p-4 text-sm space-y-1">
          <p className="flex justify-between text-ink-600">
            <span>Material</span>
            <span>{formatCurrency(materialCost)}</span>
          </p>
          <p className="flex justify-between text-ink-600">
            <span>Batch total</span>
            <span>{formatCurrency(totalCost)}</span>
          </p>
          <p className="flex justify-between font-extrabold border-t border-slate-200 pt-1">
            <span>Cost / unit</span>
            <span>{formatCurrency(perUnit)}</span>
          </p>
        </div>
      </div>

      <div className="flex gap-3">
        <button type="submit" className={btnPrimary}>
          Save BOM
        </button>
        <a href="/manufacturing/bom" className={btnSecondary}>
          Cancel
        </a>
      </div>
    </form>
  );
}
