"use client";
import ImageField from "@/components/ImageField";

import { useState } from "react";
import { Users, Store, Network, Target, CalendarDays } from "lucide-react";
import { Field, inputClass, btnPrimary, btnSecondary, StatusBadge, labelClass } from "@/components/ui";
import { cn } from "@/lib/utils";

export type PartnerOpt = { id: string; name: string; type: "distributor" | "super_stockist" };
export type TeamValues = {
  id?: string;
  imageUrl?: string | null;
  name?: string;
  email?: string | null;
  phone?: string | null;
  role?: string;
  department?: string;
  territory?: string | null;
  reportsToType?: string | null;
  reportsToCustomerId?: string | null;
  monthlyTarget?: number;
  commissionPct?: number;
  joinDate?: Date | string;
  active?: boolean;
  address?: string | null;
  salary?: number;
};

const ROLES = ["Salesman", "Admin", "Super Stockist", "Distributor", "Manager"];
const DEPARTMENTS = ["Sales", "Operations", "Warehouse", "Finance", "Management", "Other"];

function SectionLabel({ icon: Icon, children }: { icon: typeof Store; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-400 border-b border-canvas pb-2 mb-4">
      <Icon size={13} /> {children}
    </p>
  );
}

export default function TeamForm({
  action,
  values,
  cancelHref,
  submitLabel,
  partners,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: TeamValues;
  cancelHref: string;
  submitLabel: string;
  partners: PartnerOpt[];
}) {
  const [active, setActive] = useState(values?.active ?? true);
  const legacyRole = values?.role && !ROLES.includes(values.role) ? values.role : null;
  const legacyDept = values?.department && !DEPARTMENTS.includes(values.department) ? values.department : null;

  const reportsToDefault =
    values?.reportsToType && values?.reportsToCustomerId
      ? `${values.reportsToType}:${values.reportsToCustomerId}`
      : "";

  const joinDate = values?.joinDate
    ? new Date(values.joinDate).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const distributors = partners.filter((p) => p.type === "distributor");
  const superStockists = partners.filter((p) => p.type === "super_stockist");

  return (
    <form action={action} className="space-y-6">
      <div className="sm:col-span-2"><ImageField scope="employee" initialValue={values?.imageUrl} label="Team member photo" /></div>
      {values?.id && <input type="hidden" name="id" value={values.id} />}

      {/* ---------- Header: identity + active toggle ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-brand-black text-white flex items-center justify-center shrink-0">
            <Users size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
              Team Member
            </p>
            <p className="text-[15px] font-extrabold text-ink-900 leading-tight truncate">
              {values?.name || "Add Team Member"}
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

      {/* ---------- Member details ---------- */}
      <section>
        <SectionLabel icon={Store}>Member Details</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Full Name *">
            <input name="name" required defaultValue={values?.name || ""} placeholder="e.g. Ravindra Parmar" className={inputClass} />
          </Field>
          <Field label="Email *">
            <input name="email" type="email" required defaultValue={values?.email || ""} placeholder="name@company.com" className={inputClass} />
          </Field>
          <Field label="Phone">
            <input name="phone" defaultValue={values?.phone || ""} placeholder="+91 98XXX XXXXX" className={inputClass} />
          </Field>
          <Field label="Role *">
            <select name="role" required defaultValue={values?.role || "Salesman"} className={inputClass}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              {legacyRole && <option value={legacyRole}>{legacyRole}</option>}
            </select>
          </Field>
          <Field label="Territory">
            <input name="territory" defaultValue={values?.territory || ""} placeholder="e.g. West Zone, Vadodara" className={inputClass} />
          </Field>
          <Field label="Joining Date">
            <input name="joinDate" type="date" defaultValue={joinDate} className={inputClass} />
          </Field>
        </div>
      </section>

      {/* ---------- Beat & reporting ---------- */}
      <section>
        <SectionLabel icon={Network}>Beat &amp; Assignment</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Reports To">
            <select name="reportsTo" defaultValue={reportsToDefault} className={inputClass}>
              <option value="">None</option>
              {superStockists.length > 0 && (
                <optgroup label="Super Stockists">
                  {superStockists.map((p) => (
                    <option key={`super_stockist:${p.id}`} value={`super_stockist:${p.id}`}>
                      {p.name} (super_stockist)
                    </option>
                  ))}
                </optgroup>
              )}
              {distributors.length > 0 && (
                <optgroup label="Distributors">
                  {distributors.map((p) => (
                    <option key={`distributor:${p.id}`} value={`distributor:${p.id}`}>
                      {p.name} (distributor)
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Field>
          <Field label="Department">
            <select name="department" defaultValue={values?.department || "Sales"} className={inputClass}>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              {legacyDept && <option value={legacyDept}>{legacyDept}</option>}
            </select>
          </Field>
        </div>
        <p className="mt-2 text-[10px] text-ink-400">
          Super stockists and distributors appear here once a customer is flagged as one on their record.
        </p>
      </section>

      {/* ---------- Target & commission ---------- */}
      <section>
        <SectionLabel icon={Target}>Target &amp; Commission</SectionLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <Field label="Monthly Target (₹)">
            <input name="monthlyTarget" type="number" min="0" step="0.01" defaultValue={values?.monthlyTarget ?? 0} className={inputClass} />
          </Field>
          <Field label="Commission (%)">
            <input name="commissionPct" type="number" min="0" max="100" step="0.1" defaultValue={values?.commissionPct ?? 0} className={inputClass} />
          </Field>
          <Field label="Monthly Salary (₹)">
            <input name="salary" type="number" min="0" step="0.01" defaultValue={values?.salary ?? ""} placeholder="Internal" className={inputClass} />
          </Field>
        </div>
        <div className="mt-5">
          <Field label="Address">
            <input name="address" defaultValue={values?.address || ""} placeholder="Home address / office location…" className={inputClass} />
          </Field>
        </div>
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
