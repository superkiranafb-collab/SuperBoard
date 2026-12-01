import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { createLead } from "@/lib/actions-crm";
import { PageHeader, Card, Field, inputClass, btnPrimary, btnSecondary } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewLeadPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "crm")) redirect("/dashboard");

  return (
    <div>
      <PageHeader
        eyebrow="CRM"
        title="New lead"
        subtitle="Capture an enquiry — qualify it in the pipeline"
        action={
          <Link href="/leads" className={btnSecondary}>
            <ArrowLeft size={16} /> Back
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <form action={createLead} className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field label="Name *">
            <input name="name" required placeholder="Contact person" className={inputClass} />
          </Field>
          <Field label="Company">
            <input name="company" placeholder="Acme Traders" className={inputClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" placeholder="name@company.com" className={inputClass} />
          </Field>
          <Field label="Phone">
            <input name="phone" placeholder="+91 98XXX XXXXX" className={inputClass} />
          </Field>
          <Field label="Source">
            <select name="source" className={inputClass}>
              {["Website", "Referral", "Social", "Cold Call", "Exhibition", "Marketplace", "Other"].map(
                (s) => (
                  <option key={s}>{s}</option>
                )
              )}
            </select>
          </Field>
          <Field label="Priority">
            <select name="priority" className={inputClass}>
              <option>Medium</option>
              <option>High</option>
              <option>Low</option>
            </select>
          </Field>
          <Field label="Follow-up on">
            <input name="followUpAt" type="datetime-local" className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <textarea
                name="notes"
                rows={3}
                placeholder="What do they need? Budget, timeline, context…"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 flex gap-3">
            <button type="submit" className={btnPrimary}>
              Save lead
            </button>
            <Link href="/leads" className={btnSecondary}>
              Cancel
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}
