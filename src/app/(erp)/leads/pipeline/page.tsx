import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { PageHeader, NewButton } from "@/components/ui";
import LeadKanban, { type PipelineLead } from "@/components/LeadKanban";
import { LEAD_STATUSES } from "@/lib/workflow-constants";

export const dynamic = "force-dynamic";

export default async function LeadPipelinePage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "crm")) redirect("/dashboard");

  const leads = await db.lead.findMany({ orderBy: { updatedAt: "desc" } });

  const board: Record<string, PipelineLead[]> = {};
  for (const status of LEAD_STATUSES) board[status] = [];
  for (const lead of leads) {
    const col = board[lead.status] ? lead.status : "New";
    board[col].push({
      id: lead.id,
      name: lead.name,
      company: lead.company,
      phone: lead.phone,
      priority: lead.priority,
      source: lead.source,
    });
  }

  return (
    <div>
      <PageHeader
        eyebrow="CRM"
        title="Pipeline"
        subtitle="Drag leads across stages — changes save instantly"
        action={
          <NewButton href="/leads/new">
            <Plus size={16} /> New lead
          </NewButton>
        }
      />
      <LeadKanban initialLeads={board} />
      <p className="text-[11px] text-ink-400 mt-2">
        Tip: open a card to log calls and meetings, or move it into <strong>Won</strong> and convert it to a customer.{" "}
        <Link href="/leads" className="underline hover:text-ink-700">
          Switch to table view
        </Link>
      </p>
    </div>
  );
}
