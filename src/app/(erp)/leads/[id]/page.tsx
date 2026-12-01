import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Phone, Mail, Building2, CalendarClock, CheckCircle2, Circle, Trash2, Handshake } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  Badge,
  Field,
  inputClass,
  btnPrimary,
  btnSecondary,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import {
  updateLead,
  deleteLead,
  addLeadActivity,
  completeLeadActivity,
  deleteLeadActivity,
  convertLead,
} from "@/lib/actions-crm";
import { LEAD_STATUSES } from "@/lib/workflow-constants";

export const dynamic = "force-dynamic";

const ACTIVITY_KINDS = ["Call", "Meeting", "Email", "Task", "Note"] as const;

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "crm")) redirect("/dashboard");

  const { id } = await params;
  const lead = await db.lead.findUnique({
    where: { id },
    include: { activities: { orderBy: { createdAt: "desc" } } },
  });
  if (!lead) notFound();

  const converted = lead.status === "Won" && lead.customerId;

  return (
    <div>
      <PageHeader
        eyebrow="CRM · Lead"
        title={lead.name}
        subtitle={lead.company || "Individual lead"}
        action={
          <>
            <Link href="/leads" className={btnSecondary}>
              <ArrowLeft size={16} /> Leads
            </Link>
            {!converted && (
              <form action={convertLead}>
                <input type="hidden" name="id" value={lead.id} />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 bg-pastel-green text-pastel-green-ink hover:bg-[#C9F2DC] text-sm font-bold rounded-xl px-4 py-2.5 transition"
                >
                  <Handshake size={16} /> Convert to customer
                </button>
              </form>
            )}
            <DeleteButton action={deleteLead} id={lead.id} label="Delete lead" />
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Left: details + edit */}
        <div className="xl:col-span-2 space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={lead.status} />
              <Badge tone={lead.priority === "High" ? "rose" : lead.priority === "Low" ? "slate" : "amber"}>
                {lead.priority} priority
              </Badge>
              <span className="text-xs text-ink-500">Source · {lead.source}</span>
              {lead.followUpAt && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-pastel-amber-ink bg-pastel-amber rounded-full px-2.5 py-1">
                  <CalendarClock size={12} /> Follow-up {formatDate(lead.followUpAt)}
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {lead.company && (
                <p className="flex items-center gap-2 text-ink-700">
                  <Building2 size={15} className="text-ink-400" /> {lead.company}
                </p>
              )}
              {lead.phone && (
                <a href={`tel:${lead.phone}`} className="flex items-center gap-2 text-ink-700 hover:text-brand-blue">
                  <Phone size={15} className="text-ink-400" /> {lead.phone}
                </a>
              )}
              {lead.email && (
                <a href={`mailto:${lead.email}`} className="flex items-center gap-2 text-ink-700 hover:text-brand-blue">
                  <Mail size={15} className="text-ink-400" /> {lead.email}
                </a>
              )}
            </div>
            {converted && (
              <p className="mt-4 text-xs font-semibold text-pastel-green-ink bg-pastel-green/60 rounded-xl px-3 py-2 inline-flex items-center gap-2">
                <CheckCircle2 size={13} /> Converted{" "}
                <Link href="/customers" className="underline">
                  view customer →
                </Link>
              </p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[15px] font-extrabold text-ink-900 mb-4">Edit details</h2>
            <form action={updateLead} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input type="hidden" name="id" value={lead.id} />
              <Field label="Name">
                <input name="name" required defaultValue={lead.name} className={inputClass} />
              </Field>
              <Field label="Company">
                <input name="company" defaultValue={lead.company || ""} className={inputClass} />
              </Field>
              <Field label="Email">
                <input name="email" type="email" defaultValue={lead.email || ""} className={inputClass} />
              </Field>
              <Field label="Phone">
                <input name="phone" defaultValue={lead.phone || ""} className={inputClass} />
              </Field>
              <Field label="Source">
                <select name="source" defaultValue={lead.source} className={inputClass}>
                  {["Website", "Referral", "Social", "Cold Call", "Exhibition", "Marketplace", "Other"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Stage">
                <select name="status" defaultValue={lead.status} className={inputClass}>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Priority">
                <select name="priority" defaultValue={lead.priority} className={inputClass}>
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </select>
              </Field>
              <Field label="Follow-up on">
                <input
                  name="followUpAt"
                  type="datetime-local"
                  defaultValue={lead.followUpAt ? new Date(lead.followUpAt).toISOString().slice(0, 16) : ""}
                  className={inputClass}
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Notes">
                  <textarea name="notes" rows={2} defaultValue={lead.notes || ""} className={inputClass} />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className={btnPrimary}>
                  Save changes
                </button>
              </div>
            </form>
          </Card>
        </div>

        {/* Right: activity timeline */}
        <Card className="p-5 h-fit">
          <h2 className="text-[15px] font-extrabold text-ink-900">Activity timeline</h2>
          <p className="text-[11px] text-ink-500 mt-0.5">Calls, meetings, emails and tasks</p>

          <form action={addLeadActivity} className="mt-4 space-y-3 border border-line rounded-2xl p-3 bg-canvas/50">
            <input type="hidden" name="leadId" value={lead.id} />
            <div className="flex gap-2">
              <select name="kind" className={inputClass + " w-28"}>
                {ACTIVITY_KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <input name="dueAt" type="datetime-local" className={inputClass} aria-label="Due date (optional)" />
            </div>
            <textarea name="note" required rows={2} placeholder="Log a call, meeting note, follow-up…" className={inputClass} />
            <button type="submit" className={btnPrimary + " w-full"}>
              Add activity
            </button>
          </form>

          <ul className="mt-4 space-y-3">
            {lead.activities.length === 0 && (
              <li className="text-sm text-ink-500 text-center py-6">
                No activity yet — log the first call.
              </li>
            )}
            {lead.activities.map((a) => (
              <li key={a.id} className="flex items-start gap-2.5 border-b border-canvas pb-3 last:border-0">
                <form action={completeLeadActivity} className="mt-0.5">
                  <input type="hidden" name="id" value={a.id} />
                  <button
                    type="submit"
                    title={a.doneAt ? "Mark not done" : "Mark done"}
                    className="text-ink-400 hover:text-brand-emerald"
                  >
                    {a.doneAt ? (
                      <CheckCircle2 size={18} className="text-brand-emerald" />
                    ) : (
                      <Circle size={18} />
                    )}
                  </button>
                </form>
                <div className="min-w-0 flex-1">
                  <p className={`text-[13px] leading-snug ${a.doneAt ? "text-ink-400 line-through" : "text-ink-800"}`}>
                    <span className="font-bold">{a.kind}</span> · {a.note}
                  </p>
                  <p className="text-[10px] text-ink-400 mt-1">
                    {new Date(a.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    {a.dueAt && <> · due {formatDate(a.dueAt)}</>}
                  </p>
                </div>
                <form action={deleteLeadActivity}>
                  <input type="hidden" name="id" value={a.id} />
                  <button
                    type="submit"
                    aria-label="Delete activity"
                    className="text-ink-300 hover:text-brand-rose transition"
                  >
                    <Trash2 size={15} />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
