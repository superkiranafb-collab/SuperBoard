import ImageField from "@/components/ImageField";
import Link from "next/link";
import { Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";

type PartyValues = {
  id?: string;
  imageUrl?: string | null;
  name?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  gstin?: string | null;
};

export function PartyForm({
  action,
  values,
  cancelHref,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: PartyValues;
  cancelHref: string;
  submitLabel: string;
}) {
  return (
    <form action={action} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <div className="sm:col-span-2"><ImageField scope="supplier" initialValue={values?.imageUrl} label="Supplier logo" /></div>
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <Field label="Name">
        <input name="name" required defaultValue={values?.name || ""} placeholder="Full name / company" className={inputClass} />
      </Field>
      <Field label="Email">
        <input name="email" type="email" defaultValue={values?.email || ""} placeholder="name@company.com" className={inputClass} />
      </Field>
      <Field label="Phone">
        <input name="phone" defaultValue={values?.phone || ""} placeholder="+91 98XXX XXXXX" className={inputClass} />
      </Field>
      <Field label="City">
        <input name="city" defaultValue={values?.city || ""} placeholder="Vadodara" className={inputClass} />
      </Field>
      <Field label="GSTIN">
        <input name="gstin" defaultValue={values?.gstin || ""} placeholder="24ABCDE1234F1Z5" className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Address">
          <textarea name="address" rows={2} defaultValue={values?.address || ""} className={inputClass} placeholder="Street address…" />
        </Field>
      </div>
      <div className="sm:col-span-2 flex gap-3 pt-1">
        <button type="submit" className={btnPrimary}>
          {submitLabel}
        </button>
        <Link href={cancelHref} className={btnSecondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

type EmployeeValues = {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  department?: string;
  role?: string;
  salary?: number;
  status?: string;
  joinDate?: Date | string;
};

export function EmployeeForm({
  action,
  values,
  cancelHref,
  submitLabel,
}: {
  action: (formData: FormData) => Promise<void>;
  values?: EmployeeValues;
  cancelHref: string;
  submitLabel: string;
}) {
  const joinDate =
    values?.joinDate instanceof Date
      ? values.joinDate.toISOString().slice(0, 10)
      : values?.joinDate
        ? new Date(values.joinDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      {values?.id && <input type="hidden" name="id" value={values.id} />}
      <Field label="Full name">
        <input name="name" required defaultValue={values?.name || ""} placeholder="e.g. Priya Sharma" className={inputClass} />
      </Field>
      <Field label="Email">
        <input name="email" type="email" defaultValue={values?.email || ""} className={inputClass} />
      </Field>
      <Field label="Phone">
        <input name="phone" defaultValue={values?.phone || ""} className={inputClass} />
      </Field>
      <Field label="Department">
        <input name="department" required defaultValue={values?.department || ""} placeholder="e.g. Sales" className={inputClass} />
      </Field>
      <Field label="Role / designation">
        <input name="role" required defaultValue={values?.role || ""} placeholder="e.g. Sales Executive" className={inputClass} />
      </Field>
      <Field label="Monthly salary (₹)">
        <input name="salary" type="number" min="0" step="0.01" required defaultValue={values?.salary ?? ""} className={inputClass} />
      </Field>
      <Field label="Status">
        <select name="status" defaultValue={values?.status || "Active"} className={inputClass}>
          <option value="Active">Active</option>
          <option value="On Leave">On Leave</option>
          <option value="Inactive">Inactive</option>
        </select>
      </Field>
      <Field label="Joining date">
        <input name="joinDate" type="date" defaultValue={joinDate} className={inputClass} />
      </Field>
      <div className="sm:col-span-2 flex gap-3 pt-1">
        <button type="submit" className={btnPrimary}>
          {submitLabel}
        </button>
        <Link href={cancelHref} className={btnSecondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
