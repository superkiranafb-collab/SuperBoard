"use client";

import { useState } from "react";
import { Sparkles, RefreshCw, ExternalLink } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; text: string; model: string }
  | { kind: "error"; message: string; recoveryUrl?: string };

export default function AiInsightsCard({ className = "" }: { className?: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function generate() {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/ai/insights", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        setState({ kind: "done", text: data.text, model: data.model });
      } else if (data.reason === "paid_plan_required" || data.reason === "no_enabled_models") {
        setState({
          kind: "error",
          message:
            "The AI Gateway has no enabled models yet. Neon sells prepaid AI Gateway credits that work on the Free plan — add a card and buy credits, and this card springs to life.",
          recoveryUrl: data.recoveryUrl,
        });
      } else {
        setState({
          kind: "error",
          message: data.detail || data.error || "The AI Gateway could not complete the request.",
          recoveryUrl: data.recoveryUrl,
        });
      }
    } catch {
      setState({ kind: "error", message: "Network error while calling the AI Gateway." });
    }
  }

  return (
    <Card className={className}>
      <CardHeader
        icon={Sparkles}
        title="AI Insight"
        subtitle="Neon AI Gateway · live sales numbers"
        right={
          <button
            onClick={generate}
            disabled={state.kind === "loading"}
            aria-label="Generate insight"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-400 hover:bg-canvas hover:text-ink-900 transition disabled:opacity-50"
          >
            <RefreshCw size={16} className={state.kind === "loading" ? "animate-spin" : ""} />
          </button>
        }
      />
      <div className="px-5 pb-5 pt-3 min-h-[92px]">
        {state.kind === "idle" && (
          <p className="text-[13px] text-ink-500 leading-relaxed">
            Ask the gateway for the one thing this month tells you. Your live
            revenue, orders and stock data go in; a short verdict comes out.
            Meanwhile, the{" "}
            <a href="/ai" className="font-bold text-ink-900 hover:underline">
              AI Insights page
            </a>{" "}
            runs forecasting and restock analysis locally, no credits needed.
          </p>
        )}
        {state.kind === "loading" && (
          <p className="text-[13px] text-ink-500 animate-pulse">Reading this month&apos;s numbers…</p>
        )}
        {state.kind === "done" && (
          <p className="text-[13px] text-ink-900 leading-relaxed">{state.text}</p>
        )}
        {state.kind === "error" && (
          <div className="text-[13px] leading-relaxed">
            <p className="text-ink-700">{state.message}</p>
            {state.recoveryUrl && (
              <a
                href={state.recoveryUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-bold text-ink-900 hover:underline"
              >
                Open Neon Billing <ExternalLink size={12} />
              </a>
            )}
          </div>
        )}
        {state.kind === "done" && (
          <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-ink-400">
            via {state.model}
          </p>
        )}
      </div>
    </Card>
  );
}
