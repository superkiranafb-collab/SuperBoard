"use client";

import {purchaseLine,purchaseTotals} from "@/lib/golden-grain/purchase-math";
import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Truck, Search, Rows3 } from "lucide-react";
import { createPurchase } from "@/lib/actions";
import { formatCurrency } from "@/lib/utils";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";
import { cn } from "@/lib/utils";

export type SupplierOpt = { id: string; name: string; phone: string | null };
export type ProductOpt = { id: string; name: string; sku: string; unit: string; costPrice: number; gstRate?: number };
type Line = {
  productId: string;
  count: number | "";
  unit: string;
  batchNo: string;
  expDate: string;
  mfgDate: string;
  qty: number | "";
  freeQty: number;
  price: number;
  discountPct: number;
  taxLabel: string;
  cessPct: number;
};

const UNITS = ["Bag", "bag", "pcs", "kg", "g", "L", "ml", "box", "packet"];

const TAX_OPTIONS: { label: string; pct: number }[] = [
  { label: "- NONE", pct: 0 },
  { label: "IGST@0%", pct: 0 },
  { label: "GST@0%", pct: 0 },
  { label: "IGST@0.25%", pct: 0.25 },
  { label: "GST@0.25%", pct: 0.25 },
  { label: "IGST@3%", pct: 3 },
  { label: "GST@3%", pct: 3 },
  { label: "IGST@5%", pct: 5 },
  { label: "GST@5%", pct: 5 },
  { label: "IGST@12%", pct: 12 },
  { label: "GST@12%", pct: 12 },
  { label: "IGST@18%", pct: 18 },
  { label: "GST@18%", pct: 18 },
  { label: "IGST@28%", pct: 28 },
  { label: "GST@28%", pct: 28 },
  { label: "Exempted", pct: 0 },
  { label: "GST@6%", pct: 6 },
  { label: "IGST@40%", pct: 40 },
  { label: "GST@40%", pct: 40 },
];
const taxPctOf = (label: string) => TAX_OPTIONS.find((t) => t.label === label)?.pct ?? NaN;

const PAYMENT_TERMS = ["Custom", "Due On Receipt", "Net 15", "Net 30", "Net 45", "Net 60"] as const;
const PAYMENT_TYPES = ["Credit", "Cash", "UPI", "Bank Transfer", "Cheque", "RTGS", "NEFT"] as const;
const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

const TERM_DAYS: Record<string, number | null> = {
  "Custom": null,
  "Due On Receipt": 0,
  "Net 15": 15,
  "Net 30": 30,
  "Net 45": 45,
  "Net 60": 60,
};

function todayISO() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function nowTime() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function PurchaseBillForm({
  suppliers,
  products,
}: {
  suppliers: SupplierOpt[];
  products: ProductOpt[];
}) {
  const [requestId,setRequestId]=useState("");
  useEffect(()=>setRequestId(crypto.randomUUID()),[]);
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentTerms, setPaymentTerms] = useState<string>("Due On Receipt");
  const [billDate, setBillDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(todayISO());
  const [billDiscountPct, setBillDiscountPct] = useState(0);
  const [reverseCharge, setReverseCharge] = useState(false);
  const [lines, setLines] = useState<Line[]>([
    {
      productId: products[0]?.id || "",
      count: "",
      unit: products[0]?.unit || "pcs",
      batchNo: "",
      expDate: "",
      mfgDate: "",
      qty: "",
      freeQty: 0,
      price: products[0]?.costPrice || 0,
      discountPct: 0,
      taxLabel: "",
      cessPct: 0,
    },
  ]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) => s.name.toLowerCase().includes(q) || (s.phone || "").includes(q));
  }, [search, suppliers]);

  // payment terms → due date
  useEffect(() => {
    const days = TERM_DAYS[paymentTerms];
    if (days !== null && days !== undefined && billDate) setDueDate(addDays(billDate, days));
  }, [paymentTerms, billDate]);

  function pickSupplier(id: string) {
    setSupplierId(id);
    const sup = suppliers.find((s) => s.id === id);
    setPhone(sup?.phone || "");
  }

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const lineCalc = useMemo(
    () =>
      lines.map((l) => {
        const qtyNum = l.qty === "" ? 0 : l.qty;
        const taxPct = Number.isFinite(taxPctOf(l.taxLabel)) ? taxPctOf(l.taxLabel) : 0;
        return purchaseLine(qtyNum,l.price,l.discountPct,taxPct,l.cessPct);
      }),
    [lines]
  );

  const subtotal = lineCalc.reduce((s, c) => s + c.taxable, 0);
  const {taxTotal,cessTotal,preDiscount,billDiscount,grand,roundOff,total}=purchaseTotals(lineCalc,billDiscountPct);
  const totalQty = lines.reduce((s, l) => s + (l.qty === "" ? 0 : l.qty), 0);

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function onProductChange(i: number, productId: string) {
    const p = productById.get(productId);
    updateLine(i, { productId, price: p?.costPrice ?? 0, unit: p?.unit || "pcs", taxLabel: "" });
  }
  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        productId: products[0]?.id || "",
        count: "",
        unit: products[0]?.unit || "pcs",
        batchNo: "",
        expDate: "",
        mfgDate: "",
        qty: "",
        freeQty: 0,
        price: products[0]?.costPrice || 0,
        discountPct: 0,
        taxLabel: "",
        cessPct: 0,
      },
    ]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  const itemsJson = JSON.stringify(
    lines.map((l) => ({
      productId: l.productId,
      batchNo: l.batchNo,
      expDate: l.expDate,
      mfgDate: l.mfgDate,
      qty: l.qty === "" ? 0 : l.qty,
      freeQty: l.freeQty,
      unit: l.unit,
      count: l.count === "" ? 0 : l.count,
      price: l.price,
      discountPct: l.discountPct,
      taxLabel: l.taxLabel,
      taxPct: taxPctOf(l.taxLabel),
      cessPct: l.cessPct,
    }))
  );

  const cell = "w-full rounded-lg border border-line bg-white px-2 py-1.5 text-[12px] text-ink-900 outline-none focus:border-brand-emerald";
  const cellSm = cn(cell, "text-center");

  return (
    <form action={createPurchase} className="space-y-6">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="items" value={itemsJson} />

      {/* ============ Header bar ============ */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-brand-black text-white flex items-center justify-center">
            <Truck size={18} strokeWidth={1.9} />
          </span>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Purchase</p>
            <p className="text-[15px] font-extrabold text-ink-900 leading-tight">Purchase Bill Entry</p>
          </div>
        </div>
        <label className="flex items-center gap-2.5 select-none cursor-pointer rounded-xl border border-line bg-white px-4 py-2.5">
          <input type="checkbox" name="reverseCharge" className="w-4 h-4 accent-emerald-600" checked={reverseCharge} onChange={(e) => setReverseCharge(e.target.checked)} />
          <span className="text-[12px] font-bold text-ink-900">Reverse Charge</span>
          <span className="text-[10px] text-ink-400 font-semibold">(RCM — GST paid by buyer)</span>
        </label>
      </div>

      {/* ============ Supplier & bill identity ============ */}
      <div className="rounded-2xl border border-line p-4 sm:p-5">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400 mb-3 flex items-center gap-2"><Search size={12} /> Supplier &amp; Bill</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Field label="Search by Name/Phone *">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type to filter suppliers…"
              className={inputClass}
              autoComplete="off"
            />
          </Field>
          <Field label="Supplier *">
            <select name="supplierId" required value={supplierId} onChange={(e) => pickSupplier(e.target.value)} className={inputClass}>
              <option value="">{filteredSuppliers.length ? "Select supplier…" : "No match"}</option>
              {filteredSuppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone No.">
            <input value={phone} readOnly placeholder="Auto from supplier" className={cn(inputClass, "bg-canvas text-ink-500")} />
          </Field>
          <Field label="State of Supply">
            <select name="stateOfSupply" defaultValue="Gujarat" className={inputClass}>
              {STATES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </Field>

          <Field label="PO No.">
            <input name="supplierPoNo" placeholder="Supplier's PO reference" className={inputClass} />
          </Field>
          <Field label="PO Date">
            <input name="supplierPoDate" type="date" className={inputClass} />
          </Field>
          <Field label="E-Way Bill No.">
            <input name="ewayBillNo" placeholder="e.g. 281234567890" className={inputClass} />
          </Field>
          <Field label="Bill Number">
            <input name="billNumber" required placeholder="Supplier's bill number" className={inputClass} />
          </Field>
          <Field label="Bill Date">
            <input name="billDate" type="date" required value={billDate} onChange={(e) => setBillDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Time">
            <input name="billTime" type="time" defaultValue={nowTime()} className={inputClass} />
          </Field>
          <Field label="Payment Terms">
            <select name="paymentTerms" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className={inputClass}>
              {PAYMENT_TERMS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label={paymentTerms === "Custom" ? "Due Date (set manually)" : `Due Date (${paymentTerms})`}>
            <input
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              readOnly={paymentTerms !== "Custom"}
              className={cn(inputClass, paymentTerms !== "Custom" && "bg-canvas text-ink-500")}
            />
          </Field>
        </div>
      </div>

      {/* ============ Line items (wide table) ============ */}
      <div className="rounded-2xl border border-line overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-canvas border-b border-line">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400 flex items-center gap-2"><Rows3 size={12} /> Items <span className="normal-case font-bold text-ink-500">({lines.length})</span></p>
          <p className="text-[11px] font-bold text-ink-500">Qty total: <span className="text-ink-900">{totalQty}</span></p>
        </div>
        <div className="space-y-3 p-3 xl:hidden">
          {lines.map((line, index) => {
            const calc = lineCalc[index];
            return (
              <section key={index} className="rounded-xl border border-line bg-white p-3 space-y-3">
                <div className="flex items-start gap-2">
                  <Field label={`Item ${index + 1} *`} className="min-w-0 flex-1">
                    <select value={line.productId} onChange={(event) => onProductChange(index, event.target.value)} className={inputClass} required>
                      {products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.sku})</option>)}
                    </select>
                  </Field>
                  <button type="button" onClick={() => removeLine(index)} disabled={lines.length === 1} className="mt-5 min-h-11 min-w-11 rounded-xl border border-line text-brand-rose disabled:opacity-30" aria-label={`Remove item ${index + 1}`}>
                    <Trash2 size={16} className="mx-auto" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Quantity *">
                    <input type="number" min="1" required value={line.qty} onChange={(event) => updateLine(index, { qty: event.target.value === "" ? "" : Math.max(1, Number(event.target.value) || 1) })} className={inputClass} />
                  </Field>
                  <Field label="Price / unit *">
                    <input type="number" min="0" step="0.01" required value={line.price} onChange={(event) => updateLine(index, { price: Math.max(0, Number(event.target.value) || 0) })} className={inputClass} />
                  </Field>
                  <Field label="GST rate *" className="col-span-2">
                    <select required value={line.taxLabel} onChange={(event) => updateLine(index, { taxLabel: event.target.value })} className={inputClass}>
                      <option value="">Confirm GST rate…</option>
                      {TAX_OPTIONS.map((taxOption) => <option key={taxOption.label} value={taxOption.label}>{taxOption.label}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-canvas p-3 text-xs">
                  <span className="text-ink-500">Without tax</span><strong className="text-right tabular-nums">{formatCurrency(calc.base)}</strong>
                  <span className="text-ink-500">Taxable amount</span><strong className="text-right tabular-nums">{formatCurrency(calc.taxable)}</strong>
                  <span className="text-ink-500">Tax + cess</span><strong className="text-right tabular-nums">{formatCurrency(calc.tax + calc.cess)}</strong>
                </div>
                <details>
                  <summary className="cursor-pointer rounded-lg bg-canvas px-3 py-3 text-xs font-bold text-ink-700">Batch, dates, discount &amp; other fields</summary>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field label="Count">
                      <input type="number" min="1" value={line.count} placeholder="—" onChange={(event) => updateLine(index, { count: event.target.value === "" ? "" : Math.max(1, Number(event.target.value) || 1) })} className={inputClass} />
                    </Field>
                    <Field label="Free quantity">
                      <input type="number" min="0" step="1" value={line.freeQty} onChange={(event) => updateLine(index, { freeQty: Math.max(0, Number(event.target.value) || 0) })} className={inputClass} />
                    </Field>
                    <Field label="Batch number" className="col-span-2">
                      <input value={line.batchNo} onChange={(event) => updateLine(index, { batchNo: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Expiry date">
                      <input type="date" value={line.expDate} onChange={(event) => updateLine(index, { expDate: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Manufacture date">
                      <input type="date" value={line.mfgDate} onChange={(event) => updateLine(index, { mfgDate: event.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Unit">
                      <select value={line.unit} disabled title="Base stock unit; unit conversions are not configured" onChange={(event) => updateLine(index, { unit: event.target.value })} className={inputClass}>
                        {(!UNITS.includes(line.unit) && line.unit ? [line.unit, ...UNITS] : UNITS).map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </Field>
                    <Field label="Line discount %">
                      <input type="number" min="0" max="100" step="0.5" value={line.discountPct} onChange={(event) => updateLine(index, { discountPct: Math.min(100, Math.max(0, Number(event.target.value) || 0)) })} className={inputClass} />
                    </Field>
                    <Field label="Cess %">
                      <input type="number" min="0" max="100" step="0.5" value={line.cessPct} onChange={(event) => updateLine(index, { cessPct: Math.max(0, Number(event.target.value) || 0) })} className={inputClass} />
                    </Field>
                    <p className="self-end pb-2 text-xs text-ink-500">Cess amount: <strong>{formatCurrency(calc.cess)}</strong></p>
                  </div>
                </details>
              </section>
            );
          })}
        </div>
        <div className="hidden overflow-x-auto xl:block">
          <table className="min-w-[1180px] w-full text-[11px]">
            <thead>
              <tr className="text-left text-[9px] font-extrabold uppercase tracking-wider text-ink-400 bg-white">
                <th className="px-2 py-2 w-8">#</th>
                <th className="px-2 py-2 min-w-[180px]">Item *</th>
                <th className="px-2 py-2 w-14">Count</th>
                <th className="px-2 py-2 w-24">Batch No.</th>
                <th className="px-2 py-2 w-32">Exp. Date</th>
                <th className="px-2 py-2 w-32">Mfg. Date</th>
                <th className="px-2 py-2 w-16 text-right">Qty *</th>
                <th className="px-2 py-2 w-16 text-right">Free Qty</th>
                <th className="px-2 py-2 w-12">Unit</th>
                <th className="px-2 py-2 w-24 text-right">Price/Unit *</th>
                <th className="px-2 py-2 w-24 text-right">Without Tax</th>
                <th className="px-2 py-2 w-16 text-right">Disc x %</th>
                <th className="px-2 py-2 w-24 text-right">Amount</th>
                <th className="px-2 py-2 w-28">Tax %</th>
                <th className="px-2 py-2 w-20 text-right">Tax Amt</th>
                <th className="px-2 py-2 w-14 text-right">+ Cess %</th>
                <th className="px-2 py-2 w-20 text-right">Cess Amt</th>
                <th className="px-2 py-2 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const c = lineCalc[i];
                return (
                  <tr key={i} className="border-t border-line align-middle">
                    <td className="px-2 py-1.5 text-center font-bold text-ink-400">{i + 1}</td>
                    <td className="px-2 py-1.5">
                      <select value={l.productId} onChange={(e) => onProductChange(i, e.target.value)} className={cell} required>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="1" value={l.count} placeholder="—" onChange={(e) => updateLine(i, { count: e.target.value === "" ? "" : Math.max(1, Number(e.target.value) || 1) })} className={cellSm} aria-label="Count" />
                    </td>
                    <td className="px-2 py-1.5">
                      <input value={l.batchNo} onChange={(e) => updateLine(i, { batchNo: e.target.value })} placeholder="—" className={cell} />
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="date" value={l.expDate} onChange={(e) => updateLine(i, { expDate: e.target.value })} className={cell} aria-label="Expiry date" />
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="date" value={l.mfgDate} onChange={(e) => updateLine(i, { mfgDate: e.target.value })} className={cell} aria-label="Mfg date" />
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="1" required value={l.qty} placeholder="0" onChange={(e) => updateLine(i, { qty: e.target.value === "" ? "" : Math.max(1, Number(e.target.value) || 1) })} className={cn(cell, "text-right")} aria-label="Quantity" />
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="0" step="1" value={l.freeQty} onChange={(e) => updateLine(i, { freeQty: Math.max(0, Number(e.target.value) || 0) })} className={cn(cell, "text-right")} aria-label="Free quantity" />
                    </td>
                    <td className="px-2 py-1.5">
                      <select value={l.unit} disabled title="Base stock unit; unit conversions are not configured" onChange={(e) => updateLine(i, { unit: e.target.value })} className={cell} aria-label="Unit">
                        {(!UNITS.includes(l.unit) && l.unit ? [l.unit, ...UNITS] : UNITS).map((u) => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="0" step="0.01" required value={l.price} onChange={(e) => updateLine(i, { price: Math.max(0, Number(e.target.value) || 0) })} className={cn(cell, "text-right")} aria-label="Price per unit" />
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-ink-600">{formatCurrency(c.base)}</td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="0" max="100" step="0.5" value={l.discountPct} onChange={(e) => updateLine(i, { discountPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} className={cn(cell, "text-right")} aria-label="Line discount %" />
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums font-bold text-ink-900">{formatCurrency(c.taxable)}</td>
                    <td className="px-2 py-1.5">
                      <select required value={l.taxLabel} onChange={(e) => updateLine(i, { taxLabel: e.target.value })} className={cell} aria-label="Tax rate">
                        <option value="">Confirm GST rate…</option>
                        {TAX_OPTIONS.map((t) => (
                          <option key={t.label} value={t.label}>{t.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-ink-600">{formatCurrency(c.tax)}</td>
                    <td className="px-2 py-1.5">
                      <input type="number" min="0" max="100" step="0.5" value={l.cessPct} onChange={(e) => updateLine(i, { cessPct: Math.max(0, Number(e.target.value) || 0) })} className={cn(cell, "text-right")} aria-label="Cess %" />
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-ink-600">{formatCurrency(c.cess)}</td>
                    <td className="px-2 py-1.5 text-center">
                      <button type="button" onClick={() => removeLine(i)} disabled={lines.length === 1} className="w-8 h-8 rounded-lg hover:bg-brand-rose/10 text-brand-rose inline-flex items-center justify-center disabled:opacity-30" aria-label="Remove line">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 border-t border-line flex items-center justify-between">
          <button type="button" onClick={addLine} className={btnSecondary}>
            <Plus size={15} /> Add line
          </button>
          <p className="text-[11px] font-bold text-ink-500">Line totals excl. bill discount</p>
        </div>
      </div>

      {/* ============ Transport + terms & totals ============ */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-line p-4 sm:p-5 space-y-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Transport</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Transport Name">
              <input name="transportName" placeholder="e.g. VRL Logistics" className={inputClass} />
            </Field>
            <Field label="Vehicle Number">
              <input name="vehicleNo" placeholder="GJ06 AB 1234" className={inputClass} />
            </Field>
            <Field label="Delivery Date">
              <input name="deliveryDate" type="date" className={inputClass} />
            </Field>
            <Field label="Delivery Location">
              <input name="deliveryLocation" placeholder="Godown / dock…" className={inputClass} />
            </Field>
          </div>

          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400 pt-2 border-t border-canvas">Terms &amp; Conditions</p>
          <Field label="Title">
            <input name="termsTitle" placeholder="e.g. Terms of Delivery" className={inputClass} />
          </Field>
          <Field label="Terms &amp; Conditions">
            <textarea name="terms" rows={4} placeholder="Goods once received will be checked within 48h…" className={inputClass} />
          </Field>
          <Field label="Notes (internal)">
            <input name="notes" placeholder="Anything not printed on the bill…" className={inputClass} />
          </Field>
        </div>

        <div className="rounded-2xl border border-line p-4 sm:p-5 flex flex-col gap-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Payment &amp; Totals</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Payment Type">
              <select name="paymentType" defaultValue="Credit" className={inputClass}>
                {PAYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Reference No.">
              <input name="referenceNo" placeholder="Cheque / UTR / ref" className={inputClass} />
            </Field>
            <Field label="No. of copies">
              <input name="copies" type="number" min="1" max="9" defaultValue={1} className={inputClass} />
            </Field>
          </div>

          <div className="rounded-2xl bg-canvas p-4 space-y-1.5 text-sm">
            <p className="flex justify-between"><span className="text-ink-500">Taxable value</span><span className="font-semibold tabular-nums">{formatCurrency(subtotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">GST (tax)</span><span className="font-semibold tabular-nums">{formatCurrency(taxTotal)}</span></p>
            <p className="flex justify-between"><span className="text-ink-500">Cess</span><span className="font-semibold tabular-nums">{formatCurrency(cessTotal)}</span></p>
            <div className="flex flex-col items-stretch gap-2 border-t border-slate-200 pt-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <span className="text-ink-500">Discount</span>
              <span className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
                <label className="flex items-center gap-1 text-[11px] font-bold text-ink-500">
                  <input type="number" name="discountPct" min="0" max="100" step="0.5" value={billDiscountPct} onChange={(e) => setBillDiscountPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} className="w-16 rounded-lg border border-line bg-white px-2 py-1.5 text-[12px] text-right tabular-nums outline-none focus:border-brand-emerald" aria-label="Bill discount %" />
                  %
                </label>
                <span className="text-[12px] font-bold text-brand-emerald tabular-nums w-auto sm:w-28 text-right">−{formatCurrency(billDiscount)}</span>
              </span>
            </div>
            <p className="flex justify-between"><span className="text-ink-500">Round off</span><span className="font-semibold tabular-nums">{roundOff >= 0 ? "+" : "−"}{formatCurrency(Math.abs(roundOff))}</span></p>
          </div>

          {/* Grand total */}
          <div className="mt-auto rounded-2xl bg-brand-black text-white px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-pastel-green">Total</p>
              <p className="text-[10px] text-white/50 font-semibold">
                {lines.length} item{lines.length > 1 ? "s" : ""} · {totalQty} qty{reverseCharge ? " · RCM applicable" : ""}
              </p>
            </div>
            <p className="text-3xl font-black tracking-tight tabular-nums">{formatCurrency(total)}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a href="/purchases" className={btnSecondary}>
              Cancel
            </a>
            <button type="submit" className={`${btnPrimary} flex-1 justify-center text-[15px]`}>
              <Truck size={17} /> Save Purchase
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
