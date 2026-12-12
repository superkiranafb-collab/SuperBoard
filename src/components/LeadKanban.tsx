"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Phone, GripVertical } from "lucide-react";
import { moveLead } from "@/lib/actions-crm";
import { cn } from "@/lib/utils";

export type PipelineLead = {
  id: string;
  name: string;
  company: string | null;
  phone: string | null;
  priority: string;
  source: string;
};

const COLUMNS: { key: string; label: string; tone: string }[] = [
  { key: "New", label: "New", tone: "bg-pastel-blue text-pastel-blue-ink" },
  { key: "Contacted", label: "Contacted", tone: "bg-pastel-indigo text-pastel-indigo-ink" },
  { key: "Qualified", label: "Qualified", tone: "bg-pastel-amber text-pastel-amber-ink" },
  { key: "Proposal", label: "Proposal", tone: "bg-pastel-amber text-pastel-amber-ink" },
  { key: "Negotiation", label: "Negotiation", tone: "bg-pastel-amber text-pastel-amber-ink" },
  { key: "Won", label: "Won", tone: "bg-pastel-green text-pastel-green-ink" },
  { key: "Lost", label: "Lost", tone: "bg-pastel-red text-pastel-red-ink" },
];

export default function LeadKanban({
  initialLeads,
}: {
  initialLeads: Record<string, PipelineLead[]>;
}) {
  const [board, setBoard] = useState(initialLeads);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [moveError, setMoveError] = useState("");

  function moveLeadTo(leadId: string, status: string) {
    const source = Object.keys(board).find((key) => board[key]?.some((lead) => lead.id === leadId));
    const moving = source ? board[source]?.find((lead) => lead.id === leadId) : undefined;
    if (!source || !moving || source === status) return;
    setMoveError("");
    setBoard((prev) => ({
      ...prev,
      [source]: (prev[source] || []).filter((lead) => lead.id !== leadId),
      [status]: [moving, ...(prev[status] || [])],
    }));
    startTransition(async () => {
      try {
        await moveLead(leadId, status);
      } catch (err) {
        setBoard((prev) => ({
          ...prev,
          [status]: (prev[status] || []).filter((lead) => lead.id !== leadId),
          [source]: [moving, ...(prev[source] || [])],
        }));
        setMoveError(err instanceof Error ? err.message : "Could not update this lead stage. Try again.");
      }
    });
  }

  function onDrop(status: string) {
    return (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      const leadId = e.dataTransfer.getData("text/lead-id");
      if (leadId) moveLeadTo(leadId, status);
    };
  }

  return (
    <div className="space-y-2">
      {moveError && <p role="alert" className="rounded-xl border border-pastel-red bg-pastel-red/40 px-3 py-2 text-sm text-pastel-red-ink">{moveError}</p>}
      <div className={cn("flex gap-3 overflow-x-auto pb-4 overscroll-x-contain [-webkit-overflow-scrolling:touch]", isPending && "opacity-90")}>
      {COLUMNS.map((col) => (
        <div
          key={col.key}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(col.key);
          }}
          onDragLeave={() => setDragOver(null)}
          onDrop={onDrop(col.key)}
          className={cn(
            "min-w-[240px] w-[240px] shrink-0 rounded-2xl border transition-colors",
            dragOver === col.key ? "border-brand-emerald bg-pastel-green/20" : "border-line bg-canvas/60"
          )}
        >
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-line/70">
            <span className={cn("text-[10px] font-extrabold uppercase tracking-[0.14em] rounded-full px-2.5 py-1", col.tone)}>
              {col.label}
            </span>
            <span className="text-[11px] font-bold text-ink-400">
              {board[col.key]?.length || 0}
            </span>
          </div>
          <div className="p-2 space-y-2 min-h-[120px]">
            {(board[col.key] || []).map((lead) => (
              <div
                key={lead.id}
                draggable={!isPending}
                onDragStart={(e) => e.dataTransfer.setData("text/lead-id", lead.id)}
                className="erp-reference-card bg-white rounded-xl border border-line shadow-sm p-3 cursor-grab active:cursor-grabbing hover:border-ink-300 transition"
              >
                <div className="flex items-start gap-1.5">
                  <GripVertical size={14} className="text-ink-300 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <Link
                      href={`/leads/${lead.id}`}
                      className="block text-[13px] font-bold text-ink-900 hover:text-brand-blue leading-snug truncate"
                    >
                      {lead.name}
                    </Link>
                    {lead.company && (
                      <p className="text-[11px] text-ink-500 truncate">{lead.company}</p>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 pl-5">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-ink-400 truncate">
                    {lead.source}
                  </span>
                  {lead.phone && (
                    <a href={`tel:${lead.phone}`} className="text-ink-400 hover:text-brand-blue">
                      <Phone size={12} />
                    </a>
                  )}
                </div>
                <label className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-[10px] font-semibold text-ink-500 xl:hidden">
                  Move to
                  <select
                    value={col.key}
                    disabled={isPending}
                    aria-label={`Move ${lead.name} to stage`}
                    onChange={(event) => moveLeadTo(lead.id, event.target.value)}
                    className="w-full min-w-0 rounded-lg border border-line bg-white px-2 py-2 text-sm"
                  >
                    {COLUMNS.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}
                  </select>
                </label>
              </div>
            ))}
            {(board[col.key] || []).length === 0 && (
              <p className="text-[10px] text-ink-400 text-center py-4 border border-dashed border-line rounded-xl">
                Drop leads here
              </p>
            )}
          </div>
        </div>
      ))}
      </div>
    </div>
  );
}
