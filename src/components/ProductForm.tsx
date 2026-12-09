"use client";

import ImageField from "@/components/ImageField";
import { useState } from "react";
import { Package, Upload, X, Loader2, Link2, ImageOff } from "lucide-react";
import { Field, inputClass, btnPrimary, btnSecondary, StatusBadge, labelClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export type CategoryOpt = { id: string; name: string };

export type ProductValues = {
  id?: string;
  name?: string;
  sku?: string;
  description?: string | null;
  hsn?: string | null;
  gstRate?: number;
  imageUrl?: string | null;
  active?: boolean;
  categoryId?: string | null;
  stock?: number;
  reorderLevel?: number;
  costPrice?: number;
  salePrice?: number;
  unit?: string;
};

const GST_OPTIONS = [
  { value: 0, label: "0% (Exempt)" },
  { value: 5, label: "5%" },
  { value: 12, label: "12%" },
  { value: 18, label: "18%" },
  { value: 28, label: "28%" },
  { value: 40, label: "40%" },
];
const UNITS = ["pcs", "kg", "g", "L", "ml", "box", "packet"];

export default function ProductForm({
  action,
  values,
  cancelHref,
  submitLabel,
  categories,
  initialPreviewUrl,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: ProductValues;
  cancelHref: string;
  submitLabel: string;
  categories: CategoryOpt[];
  /** Signed URL of the stored image, resolved server-side (edit mode). */
  initialPreviewUrl?: string | null;
}) {
  const [active, setActive] = useState(values?.active ?? true);
  const [requestId] = useState(()=>crypto.randomUUID());

  const legacyUnit = values?.unit && !UNITS.includes(values.unit) ? values.unit : null;

  return (
    <form action={action} className="space-y-6">
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      {!values?.id && <input type="hidden" name="requestId" value={requestId} />}

      {/* ---------- Header: identity + active toggle ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-brand-black text-white flex items-center justify-center shrink-0">
            <Package size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
              Product
            </p>
            <p className="text-[15px] font-extrabold text-ink-900 leading-tight truncate">
              {values?.name || "Add New Product"}
            </p>
          </div>
        </div>
        <label className="flex items-center gap-2.5 select-none">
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

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ---------- Fields ---------- */}
        <div className="lg:col-span-3 space-y-5">
          <Field label="Product Name *">
            <input name="name" required defaultValue={values?.name || ""} placeholder="e.g. RYNA Mango Sparkling Drink 250ml" className={inputClass} />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="SKU *">
              <input name="sku" required defaultValue={values?.sku || ""} placeholder="e.g. SKU138778" className={inputClass} />
            </Field>
            <Field label="Category *">
              <select name="categoryId" required defaultValue={values?.categoryId || ""} className={inputClass}>
                <option value="">Select category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="Price (₹) *">
              <input name="salePrice" type="number" required min="0" step="0.01" defaultValue={values?.salePrice ?? ""} placeholder="0.00" className={inputClass} />
            </Field>
            <Field label="Cost Price (₹)">
              <input name="costPrice" type="number" min="0" step="0.01" defaultValue={values?.costPrice ?? ""} placeholder="0.00" className={inputClass} />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Field label="GST Rate (%)">
              <select name="gstRate" defaultValue={String(values?.gstRate ?? 18)} className={inputClass}>
                {GST_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="HSN Code">
              <input name="hsn" defaultValue={values?.hsn || ""} placeholder="e.g. 2202" className={inputClass} />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <Field label={values?.id ? "Stock Quantity (change via audited adjustment)" : "Opening Stock (journaled at creation)"}>
              <input name="stock" type="number" min="0" step="1" defaultValue={values?.stock ?? 0} readOnly={!!values?.id} className={inputClass + (values?.id ? " opacity-70" : "")} />
            </Field>
            <Field label="Reorder Level">
              <input name="reorderLevel" type="number" min="0" defaultValue={values?.reorderLevel ?? 10} className={inputClass} />
            </Field>
            <Field label="Unit">
              <select name="unit" defaultValue={values?.unit || "pcs"} className={inputClass}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
                {legacyUnit && <option value={legacyUnit}>{legacyUnit}</option>}
              </select>
            </Field>
          </div>

          <Field label="Description">
            <textarea name="description" rows={3} defaultValue={values?.description || ""} placeholder="Short description, pack size, shelf life…" className={inputClass} />
          </Field>
        </div>

        <div className="lg:col-span-2"><ImageField scope="product" initialValue={values?.imageUrl} initialPreviewUrl={initialPreviewUrl} label="Product image" /></div>
      </div>

      {/* ---------- Submit ---------- */}
      <div className="flex flex-wrap gap-3 pt-1 border-t border-canvas">
        <a href={cancelHref} className={cn(btnSecondary, "mt-4")}>
          Cancel
        </a>
        <button type="submit" className={cn(btnPrimary, "mt-4")}>
          <Package size={15} /> {submitLabel}
        </button>
      </div>
    </form>
  );
}
