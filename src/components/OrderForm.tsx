"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, PackageOpen, ShoppingCart, CalendarDays, Truck } from "lucide-react";
import { createOrder, createPurchase } from "@/lib/actions";
import { formatCurrency } from "@/lib/utils";
import { Field, inputClass, btnPrimary, btnSecondary, StatusBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

type ProductOpt = { id: string; name: string; sku: string; stock: number; price: number; unit?: string };
type PartyOpt = { id: string; name: string };
type SalesmanOpt = { id: string; name: string; department: string };
type Line = { productId: string; qty: number; price: number };

const ORDER_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
const PAYMENT_STATUSES = ["Unpaid", "Partial", "Paid"];
const PAYMENT_METHODS = ["Cash", "Credit", "UPI", "Bank Transfer", "Cheque"];

export default function OrderForm({
  mode,
  parties,
  products,
  salesmen = [],
  nextNumber,
}: {
  mode: "sale" | "purchase";
  parties: PartyOpt[];
  products: ProductOpt[];
  salesmen?: SalesmanOpt[];
  nextNumber?: string;
}) {
  // Empty by default — the "Add First Item" empty state is part of the design.
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState("Pending");
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState<number | "">("");
  const [taxMode,setTaxMode]=useState("exclusive");
  const [received,setReceived]=useState<number | "">("");
  const [requestId,setRequestId]=useState("");
  const [customerMode,setCustomerMode]=useState<"existing"|"new">(mode==="sale"&&parties.length===0?"new":"existing");
  useEffect(()=>setRequestId(crypto.randomUUID()),[]);
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));

  const subtotal = useMemo(
    () => lines.reduce((s, l) => s + l.qty * l.price, 0),
    [lines]
  );
  const discountAmt = (subtotal * discount) / 100;
  const rounded=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
  const totals=lines.map(l=>{const amount=rounded(l.qty*l.price*(1-discount/100));const net=taxMode==="inclusive"?rounded(amount/(1+Number(tax)/100)):amount;const taxValue=taxMode==="none"?0:taxMode==="inclusive"?rounded(amount-net):rounded(net*Number(tax)/100);return {net,taxValue};});
  const net=rounded(totals.reduce((sum,l)=>sum+l.net,0));
  const taxAmt=rounded(totals.reduce((sum,l)=>sum+l.taxValue,0));
  const total=rounded(net+taxAmt);

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function onProductChange(i: number, productId: string) {
    const p = products.find((x) => x.id === productId);
    updateLine(i, { productId, price: p?.price || 0 });
  }
  function addLine() {
    const p = products[0];
    setLines((prev) => [
      ...prev,
      { productId: p?.id || "", qty: 0, price: p?.price || 0 },
    ]);
  }
  function removeLine(i: number) {
    setLines((prev) => prev.filter((_, idx) => idx !== i));
  }

  const action = mode === "sale" ? createOrder : createPurchase;
  const partyLabel = mode === "sale" ? "Customer" : "Supplier";
  const partyField = mode === "sale" ? "customerId" : "supplierId";
  const isSale = mode === "sale";

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="requestId" value={requestId}/><input type="hidden" name="customerMode" value={isSale?customerMode:"existing"}/><input type="hidden" name="items" value={JSON.stringify(lines)} />

      {/* ---------- Order header: # + status pill ---------- */}
      {isSale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-brand-black text-white flex items-center justify-center">
              <ShoppingCart size={18} strokeWidth={1.9} />
            </span>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
                Order #
              </p>
              <p className="text-[15px] font-extrabold text-ink-900 leading-tight">
                {nextNumber || "Auto on save"}
              </p>
            </div>
          </div>
          <StatusBadge status={status} />
        </div>
      )}

      {/* ---------- Customer, salesman, dates ---------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="space-y-2">
          {(!isSale||customerMode==="existing") ? <Field label={`${partyLabel} *`}>
            <select name={partyField} required className={inputClass} defaultValue="">
              <option value="">Select {partyLabel.toLowerCase()}…</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field> : <div className="rounded-2xl border border-brand-emerald/30 bg-brand-emerald/5 p-4 space-y-3">
            <p className="text-sm font-bold text-ink-900">Add first-time customer</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Contact name *"><input name="newCustomerName" required maxLength={160} className={inputClass} placeholder="Customer / owner name" /></Field>
              <Field label="Shop / business name *"><input name="newCustomerShop" required maxLength={200} className={inputClass} placeholder="Shop name" /></Field>
              <Field label="Phone *"><input name="newCustomerPhone" required minLength={5} maxLength={40} className={inputClass} placeholder="Phone number" /></Field>
              <Field label="Email"><input name="newCustomerEmail" type="email" maxLength={200} className={inputClass} placeholder="Optional email" /></Field>
              <Field label="Address"><input name="newCustomerAddress" maxLength={500} className={inputClass} placeholder="Street / area" /></Field>
              <Field label="City"><input name="newCustomerCity" maxLength={100} className={inputClass} /></Field>
              <Field label="State"><input name="newCustomerState" maxLength={100} className={inputClass} /></Field>
              <Field label="GSTIN"><input name="newCustomerGstin" maxLength={20} className={inputClass} /></Field>
            </div>
            <p className="text-xs text-ink-500">Saving this order also saves the customer in Customers for future orders.</p>
          </div>}
          {isSale && <button type="button" onClick={()=>setCustomerMode(customerMode==="existing"?"new":"existing")} className={btnSecondary+" text-xs"}>{customerMode==="existing"?"＋ Add first-time customer":"Choose an existing customer instead"}</button>}
        </div>

        {isSale && (
          <Field label="Salesman">
            <select name="salesmanId" className={inputClass} defaultValue="">
              <option value="">Select salesman…</option>
              {salesmen.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.department}
                </option>
              ))}
            </select>
          </Field>
        )}

        {isSale && (
          <>
            <Field label="Order Date">
              <input
                type="date"
                name="orderDate"
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Expected Delivery">
              <input type="date" name="expectedDelivery" className={inputClass} />
            </Field>
          </>
        )}

        <Field label="Notes (optional)" className={isSale ? "sm:col-span-2" : ""}>
          <input name="notes" placeholder="Anything to note…" className={inputClass} />
        </Field>
      </div>

      {/* ---------- Items ---------- */}
      <div className="rounded-2xl border border-slate-100 overflow-hidden" role="group" aria-label="Editable order items">
        <div className="flex items-center justify-between gap-3 px-3 sm:px-4 py-3 bg-canvas">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink-500">
            Order Items
          </p>
          {lines.length > 0 && (
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 text-xs font-bold rounded-lg border border-line bg-white px-3 py-1.5 text-ink-800 hover:text-ink-900 hover:border-ink-300 transition"
            >
              <Plus size={13} /> Add Item
            </button>
          )}
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 px-6 text-center">
            <span className="w-12 h-12 rounded-2xl bg-canvas text-ink-400 flex items-center justify-center mb-3">
              <PackageOpen size={22} />
            </span>
            <p className="text-sm font-semibold text-ink-500">No items added yet</p>
            <button
              type="button"
              onClick={addLine}
              className="mt-3 inline-flex items-center gap-2 text-sm font-bold rounded-xl border border-dashed border-ink-300 text-ink-700 hover:text-ink-900 hover:border-ink-500 px-4 py-2 transition"
            >
              <Plus size={14} /> Add First Item
            </button>
          </div>
        ) : (
          <>
            <div className="sm:hidden divide-y divide-slate-100">
              {lines.map((line, i) => (
                <section key={`mobile-${i}`} className="p-3 space-y-3">
                  <Field label="Product" className="min-w-0">
                    <select value={line.productId} onChange={(e) => onProductChange(i, e.target.value)} className={inputClass}>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) · stock {p.stock} {p.unit || "units"}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Quantity">
                      <input type="number" min="1" value={line.qty} onChange={(e) => updateLine(i, { qty: Math.max(0, Number(e.target.value) || 0) })} className={inputClass} />
                    </Field>
                    <Field label="Price / unit">
                      <input type="number" min="0" step="0.01" value={line.price} onChange={(e) => updateLine(i, { price: Number(e.target.value) || 0 })} className={inputClass} />
                    </Field>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5">
                    <span className="text-xs font-semibold text-ink-500">Line amount</span>
                    <strong className="text-sm tabular-nums">{formatCurrency(line.qty * line.price)}</strong>
                  </div>
                  <button type="button" onClick={() => removeLine(i)} className="min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm font-semibold text-brand-rose" aria-label={`Remove item ${i + 1}`}>
                    <Trash2 size={15} className="mr-2 inline" />Remove item
                  </button>
                </section>
              ))}
            </div>
            <div className="hidden sm:block">
            <div className="grid min-w-[390px] grid-cols-[1fr_90px_110px_110px_40px] gap-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-ink-400 border-b border-slate-50">
              <span>Product</span>
              <span>Qty</span>
              <span>Price</span>
              <span className="text-right">Amount</span>
              <span></span>
            </div>
            {lines.map((line, i) => (
              <div
                key={i}
                className="grid min-w-[390px] grid-cols-[1fr_90px_110px_110px_40px] gap-2 px-4 py-2.5 border-t border-slate-50 items-center"
              >
                <select
                  value={line.productId}
                  onChange={(e) => onProductChange(i, e.target.value)}
                  className={inputClass}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) · stock {p.stock} {p.unit || "units"}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={line.qty}
                  onChange={(e) => updateLine(i, { qty: Math.max(0, Number(e.target.value) || 0) })}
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
                  className="w-8 h-8 rounded-lg hover:bg-brand-rose/10 text-brand-rose flex items-center justify-center"
                  aria-label="Remove item"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            </div>
          </>
        )}
      </div>

      {/* ---------- Status / payment / totals ---------- */}
      {isSale && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Field label="Order Status">
            <select
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className={inputClass}
            >
              {ORDER_STATUSES.filter(s=>s!=="Cancelled").map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Payment Status">
            <input readOnly value={Number(received)>=total&&total>0?"Paid":Number(received)>0?"Partial":"Unpaid"} className={inputClass}/>
            <p className="mt-1 text-xs">Calculated from the recorded received amount.</p>
          </Field>
          <Field label="Payment Method">
            <select name="paymentMethod" required defaultValue="" className={inputClass}>
              <option value="">Select method…</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 items-start">
        {isSale && (
          <>
            <Field label="Discount %">
              <input
                type="number"
                name="discount"
                min="0"
                max="100"
                step="0.5"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className={inputClass}
              />
            </Field>
            <Field label="Tax treatment"><select name="taxMode" value={taxMode} onChange={e=>{setTaxMode(e.target.value);if(e.target.value==='none')setTax(0)}} className={inputClass}><option value="exclusive">GST extra (exclusive)</option><option value="inclusive">GST included (inclusive)</option><option value="none">Non-tax invoice</option></select></Field>
            <Field label="Received amount (₹)"><input name="receivedAmount" type="number" min="0" max={total.toFixed(2)} step="0.01" required value={received} onChange={e=>setReceived(e.target.value===''?'':Number(e.target.value))} className={inputClass} placeholder="Enter 0 for credit"/></Field>
            <Field label="Tax % (GST) — confirm product master rate">
              <input
                type="number"
                name="tax"
                min="0"
                step="0.5"
                value={tax}
                required placeholder="Select the verified rate" max="40" onChange={(e) => setTax(e.target.value===''?'':Number(e.target.value))}
                className={inputClass}
              />
            </Field>
          </>
        )}
        <div
          className={cn(
            "rounded-2xl bg-canvas p-4 space-y-1.5 text-sm",
            isSale ? "sm:col-span-1" : "sm:col-span-3 max-w-sm sm:ml-auto"
          )}
        >
          <p className="flex justify-between">
            <span className="text-ink-500">Subtotal</span>
            <span className="font-semibold">{formatCurrency(subtotal)}</span>
          </p>
          {isSale && (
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

      {/* ---------- Submit ---------- */}
      <div className="flex flex-wrap gap-3 pt-1 border-t border-canvas">
        <a href={isSale ? "/sales" : "/purchases"} className={cn(btnSecondary, "mt-4")}>
          Cancel
        </a>
        <button
          type="submit"
          disabled={lines.length === 0 || (isSale && !requestId)}
          className={cn(btnPrimary, "mt-4 disabled:opacity-50 disabled:cursor-not-allowed")}
        >
          {isSale ? "Create Order" : "Create Purchase Order"}
        </button>
      </div>
    </form>
  );
}
