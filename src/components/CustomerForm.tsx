"use client";
import ImageField from "@/components/ImageField";

import { useMemo, useState } from "react";
import { Users, X, Plus, Store, Building2, PhoneCall, MapPinned, PackagePlus } from "lucide-react";
import { Field, inputClass, btnPrimary, btnSecondary, StatusBadge, labelClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export type SalesmanOpt = { id: string; name: string; department: string };
export type DistributorOpt = { id: string; name: string };
export type ProductOpt = { id: string; name: string; sku: string };

export type CustomerValues = {
  id?: string;
  imageUrl?: string | null;
  customerCode?: string | null;
  name?: string;
  shopOwnerName?: string | null;
  shopName?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  address?: string | null;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  city?: string | null;
  territory?: string | null;
  gstin?: string | null;
  beat?: string | null;
  assignedSalesmanId?: string | null;
  assignedDistributorId?: string | null;
  preferredProductIds?: string[];
  creditLimit?: number;
  active?: boolean;
  isDistributor?: boolean;
  isSuperStockist?: boolean;
  notes?: string | null;
};

function SectionLabel({ icon: Icon, children }: { icon: typeof Store; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-400 border-b border-canvas pb-2 mb-4">
      <Icon size={13} /> {children}
    </p>
  );
}

export default function CustomerForm({
  action,
  values,
  cancelHref,
  submitLabel,
  nextCode,
  salesmen,
  distributors,
  products,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: CustomerValues;
  cancelHref: string;
  submitLabel: string;
  nextCode?: string;
  salesmen: SalesmanOpt[];
  distributors: DistributorOpt[];
  products: ProductOpt[];
}) {
  const [preferred, setPreferred] = useState<string[]>(values?.preferredProductIds ?? []);
  const [pick, setPick] = useState("");
  const [active, setActive] = useState(values?.active ?? true);
  const [isDistributor, setIsDistributor] = useState(values?.isDistributor ?? false);
  const [isSuperStockist, setIsSuperStockist] = useState(values?.isSuperStockist ?? false);

  const preferredProducts = useMemo(
    () => preferred.map((id) => products.find((p) => p.id === id)).filter(Boolean) as ProductOpt[],
    [preferred, products]
  );
  const available = products.filter((p) => !preferred.includes(p.id));

  function addPreferred() {
    if (!pick || preferred.includes(pick)) return;
    setPreferred((prev) => [...prev, pick]);
    setPick("");
  }
  function removePreferred(id: string) {
    setPreferred((prev) => prev.filter((x) => x !== id));
  }

  return (
    <form action={action} className="space-y-6">
      <div className="sm:col-span-2"><ImageField scope="customer" initialValue={values?.imageUrl} label="Customer photo / logo" /></div>
      <input type="hidden" name="preferredProductIds" value={JSON.stringify(preferred)} />
      {values?.id && <input type="hidden" name="id" value={values.id} />}

      {/* ---------- Header: Customer ID + active toggle ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-brand-black text-white flex items-center justify-center shrink-0">
            <Store size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
              Customer ID
            </p>
            <p className="text-[15px] font-extrabold text-ink-900 leading-tight truncate">
              {values?.customerCode || nextCode || "Auto on save"}
            </p>
          </div>
        </div>
        <label className="flex items-center gap-2.5 cursor-select-none select-none">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
            Active Status
          </span>
          <input
            type="checkbox"
            name="active"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="sr-only"
          />
          <button
            type="button"
            role="switch"
            aria-checked={active}
            aria-label="Toggle active status"
            onClick={() => setActive((v) => !v)}
            className={cn(
              "w-12 h-7 rounded-full p-1 transition-colors",
              active ? "bg-brand-emerald" : "bg-slate-300"
            )}
          >
            <span
              className={cn(
                "block w-5 h-5 rounded-full bg-white shadow transition-transform",
                active && "translate-x-5"
              )}
            />
          </button>
          <StatusBadge status={active ? "Active" : "Inactive"} />
        </label>
      </div>

      {/* ---------- Basic Information ---------- */}
      <section>
        <SectionLabel icon={Building2}>Basic Information</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Customer Name *">
            <input name="name" required defaultValue={values?.name || ""} placeholder="Legal / account name" className={inputClass} />
          </Field>
          <Field label="Shop Owner Name">
            <input name="shopOwnerName" defaultValue={values?.shopOwnerName || ""} placeholder="Owner / proprietor" className={inputClass} />
          </Field>
        </div>

        <p className={cn(labelClass, "mt-4 text-ink-400")}>Shop Details</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Shop Name *">
            <input name="shopName" required defaultValue={values?.shopName || ""} placeholder="Central Supermart" className={inputClass} />
          </Field>
          <Field label="GST Number">
            <input name="gstin" defaultValue={values?.gstin || ""} placeholder="24ABCDE1234F1Z5" className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Shop Address">
              <input name="address" defaultValue={values?.address || ""} placeholder="Street, landmark, area…" className={inputClass} />
            </Field>
          </div>
          <Field label="Town/City">
            <input name="city" defaultValue={values?.city || ""} placeholder="Vadodara" className={inputClass} />
          </Field>
          <Field label="Village / locality"><input name="village" defaultValue={values?.village || ""} placeholder="Village or locality" className={inputClass} /></Field>
          <Field label="District"><input name="district" defaultValue={values?.district || ""} placeholder="e.g. Vadodara" className={inputClass} /></Field>
          <Field label="State / province"><input name="state" defaultValue={values?.state || ""} placeholder="e.g. Gujarat" className={inputClass} /></Field>
          <Field label="PIN / postal code"><input name="postalCode" defaultValue={values?.postalCode || ""} placeholder="e.g. 390001" className={inputClass} /></Field>
          <Field label="Country"><input name="country" defaultValue={values?.country || ""} placeholder="e.g. India" className={inputClass} /></Field>
          <Field label="Territory">
            <input name="territory" defaultValue={values?.territory || ""} placeholder="e.g. West Zone, Vadodara Urban" className={inputClass} />
          </Field>
        </div>
      </section>

      <p className="text-xs text-ink-400">Complete address, village, district, state and PIN improve automatic map matching. Address lookup uses the configured external geocoding provider.</p>

      {/* ---------- Contact Information ---------- */}
      <section>
        <SectionLabel icon={PhoneCall}>Contact Information</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Field label="Phone Number *">
            <input name="phone" required defaultValue={values?.phone || ""} placeholder="+91 98XXX XXXXX" className={inputClass} />
          </Field>
          <Field label="Mobile Number">
            <input name="mobile" defaultValue={values?.mobile || ""} placeholder="+91 70XXX XXXXX" className={inputClass} />
          </Field>
          <Field label="Email ID">
            <input name="email" type="email" defaultValue={values?.email || ""} placeholder="shop@example.com" className={inputClass} />
          </Field>
        </div>
      </section>

      {/* ---------- Beat & Assignment ---------- */}
      <section>
        <SectionLabel icon={MapPinned}>Beat &amp; Assignment</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Field label="Beat (Optional)">
            <input name="beat" defaultValue={values?.beat || ""} placeholder="e.g. Route 7 — Sunday" className={inputClass} />
          </Field>
          <Field label="Assigned Salesman">
            <select name="assignedSalesmanId" className={inputClass} defaultValue={values?.assignedSalesmanId || ""}>
              <option value="">None</option>
              {salesmen.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.department}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assigned Distributor">
            <select name="assignedDistributorId" className={inputClass} defaultValue={values?.assignedDistributorId || ""}>
              <option value="">None</option>
              {distributors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-ink-600 cursor-pointer select-none w-fit">
            <input
              type="checkbox"
              name="isDistributor"
              checked={isDistributor}
              onChange={(e) => setIsDistributor(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
            This customer is a distributor (appears in Assigned Distributor list)
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-ink-600 cursor-pointer select-none w-fit">
            <input
              type="checkbox"
              name="isSuperStockist"
              checked={isSuperStockist}
              onChange={(e) => setIsSuperStockist(e.target.checked)}
              className="w-4 h-4 accent-emerald-600"
            />
            This customer is a super stockist (appears in Reports To list)
          </label>
        </div>
      </section>

      {/* ---------- Preferred Products + credit limit ---------- */}
      <section>
        <SectionLabel icon={PackagePlus}>Preferred Products</SectionLabel>
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={pick} onChange={(e) => setPick(e.target.value)} className={inputClass}>
            <option value="">Select product to add…</option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <button type="button" onClick={addPreferred} className={cn(btnSecondary, "shrink-0")}>
            <Plus size={15} /> Add
          </button>
        </div>
        {preferredProducts.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {preferredProducts.map((p) => (
              <li
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-pastel-blue text-pastel-blue-ink text-[11px] font-bold pl-3 pr-1.5 py-1.5"
              >
                <span className="max-w-56 truncate">{p.name} <span className="font-medium opacity-70">· {p.sku}</span></span>
                <button
                  type="button"
                  onClick={() => removePreferred(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="w-5 h-5 rounded-full hover:bg-white/60 flex items-center justify-center"
                >
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-xs text-ink-400">No preferred products yet — add what this outlet usually stocks.</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mt-5">
          <Field label="Credit Limit (₹)">
            <input
              type="number"
              name="creditLimit"
              min="0"
              step="0.01"
              defaultValue={values?.creditLimit ?? 0}
              className={inputClass}
            />
          </Field>
        </div>
      </section>

      {/* ---------- Notes ---------- */}
      <section>
        <Field label="Notes">
          <textarea name="notes" rows={2} defaultValue={values?.notes || ""} placeholder="Delivery windows, special terms, owner preferences…" className={inputClass} />
        </Field>
      </section>

      {/* ---------- Submit ---------- */}
      <div className="flex flex-wrap gap-3 pt-1 border-t border-canvas">
        <a href={cancelHref} className={cn(btnSecondary, "mt-4")}>
          Cancel
        </a>
        <button type="submit" className={cn(btnPrimary, "mt-4")}>
          <Users size={15} /> {submitLabel}
        </button>
      </div>
    </form>
  );
}
