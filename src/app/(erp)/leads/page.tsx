import Link from "next/link";
import { Plus, Search, UserPlus, PhoneCall, Trophy, CalendarClock } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  Badge,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
  StatCard,
} from "@/components/ui";
import { LEAD_STATUSES } from "@/lib/workflow-constants";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const session = await getSession();
  if (!session || !canAccess(session.role, "crm")) redirect("/dashboard");

  const { q, status, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const query = (q || "").trim();

  const where = {
    ...(status ? { status } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { company: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query } },
          ],
        }
      : {}),
  };

  const [leads, total, openCount, wonCount, dueToday] = await Promise.all([
    db.lead.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.lead.count({ where }),
    db.lead.count({ where: { status: { notIn: ["Won", "Lost"] } } }),
    db.lead.count({ where: { status: "Won" } }),
    db.lead.count({
      where: {
        followUpAt: { lte: new Date(Date.now() + 24 * 3600 * 1000) },
        status: { notIn: ["Won", "Lost"] },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        eyebrow="CRM"
        title="Leads"
        subtitle={`${total} ${status || "total"} lead${total === 1 ? "" : "s"}${query ? ` matching “${query}”` : ""}`}
        action={
          <>
            <Link href="/leads/pipeline" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-700 hover:text-ink-900 px-3 py-2.5 rounded-xl hover:bg-canvas transition">
              Pipeline view →
            </Link>
            <NewButton href="/leads/new">
              <Plus size={16} /> New lead
            </NewButton>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <StatCard label="Open leads" value={String(openCount)} icon={UserPlus} tone="blue" />
        <StatCard label="Follow-ups due" value={String(dueToday)} icon={CalendarClock} tone="amber" />
        <StatCard label="Won" value={String(wonCount)} icon={Trophy} tone="green" />
        <StatCard label="This page" value={String(leads.length)} icon={PhoneCall} tone="indigo" />
      </div>

      {/* Filters */}
      <Card className="p-4 mb-4">
        <form className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
            <input
              name="q"
              defaultValue={query}
              placeholder="Search name, company, email, phone…"
              className="w-full rounded-xl border border-line bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/15"
            />
          </div>
          <select
            name="status"
            defaultValue={status || ""}
            className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-emerald"
          >
            <option value="">All stages</option>
            {LEAD_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 bg-brand-black text-white text-sm font-semibold rounded-xl px-4 py-2.5"
          >
            Filter
          </button>
        </form>
      </Card>

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Lead</Th>
              <Th>Source</Th>
              <Th>Priority</Th>
              <Th>Stage</Th>
              <Th>Follow-up</Th>
              <Th className="text-right">View</Th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id} className="hover:bg-canvas/60">
                <Td>
                  <Link href={`/leads/${l.id}`} className="block">
                    <span className="font-semibold text-ink-900 hover:text-brand-blue">
                      {l.name}
                    </span>
                    <span className="block text-[11px] text-ink-500">
                      {l.company || l.email || l.phone || "—"}
                    </span>
                  </Link>
                </Td>
                <Td className="text-ink-600">{l.source}</Td>
                <Td>
                  <Badge
                    tone={l.priority === "High" ? "rose" : l.priority === "Low" ? "slate" : "amber"}
                  >
                    {l.priority}
                  </Badge>
                </Td>
                <Td>
                  <StatusBadge status={l.status} />
                </Td>
                <Td className="text-ink-500">
                  {l.followUpAt ? formatDate(l.followUpAt) : "—"}
                </Td>
                <Td className="text-right">
                  <Link
                    href={`/leads/${l.id}`}
                    className="text-sm font-semibold text-brand-blue hover:underline"
                  >
                    Open
                  </Link>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {leads.length === 0 && (
          <EmptyState
            title="No leads yet"
            description="Create your first lead or capture enquiries from the website and referrals."
            action={
              <NewButton href="/leads/new">
                <Plus size={16} /> Add lead
              </NewButton>
            }
          />
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-line text-sm">
            <span className="text-ink-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={`/leads?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(status ? { status } : {}), page: String(page - 1) })}`}
                  className="px-3 py-1.5 rounded-lg border border-line hover:bg-canvas font-semibold"
                >
                  ← Prev
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={`/leads?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(status ? { status } : {}), page: String(page + 1) })}`}
                  className="px-3 py-1.5 rounded-lg border border-line hover:bg-canvas font-semibold"
                >
                  Next →
                </Link>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
