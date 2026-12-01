"use client";

import { useState, useTransition } from "react";
import { Sparkles, SendHorizonal, Bot, User } from "lucide-react";
import { askAi } from "@/app/(erp)/ai/actions";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "What is revenue this month?",
  "Top selling product?",
  "Which products are low on stock?",
  "Forecast next 30 days",
] as const;

export default function AskAiBox() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(q: string) {
    const text = q.trim();
    if (!text || pending) return;
    setQuestion(text);
    startTransition(async () => {
      const result = await askAi(text);
      setAnswer(result);
    });
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Sparkles size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-emerald pointer-events-none" />
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder='Ask anything — e.g. "revenue this month", "top product", "pending orders", "forecast"…'
            aria-label="Ask your ERP"
            className="w-full rounded-2xl border border-line bg-canvas pl-11 pr-4 py-3.5 text-sm text-ink-900 outline-none focus:border-brand-emerald placeholder:text-ink-400"
          />
        </div>
        <button
          type="submit"
          disabled={pending || !question.trim()}
          className={cn(
            "rounded-2xl bg-brand-black text-white px-4 sm:px-5 py-3.5 flex items-center gap-2 text-sm font-bold transition hover:bg-brand-black/90 disabled:opacity-40 disabled:cursor-not-allowed"
          )}
        >
          {pending ? <span className="animate-pulse">Thinking…</span> : (<><SendHorizonal size={16} /><span className="hidden sm:inline">Ask</span></>)}
        </button>
      </form>

      {/* suggestion chips */}
      <div className="flex flex-wrap gap-2 mt-2.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => submit(s)}
            disabled={pending}
            className="text-[11px] font-semibold text-ink-600 bg-white border border-line rounded-full px-3 py-1.5 hover:border-brand-emerald hover:text-ink-900 transition disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* answer */}
      {answer && (
        <div className="mt-3 space-y-2 rounded-2xl border border-line bg-canvas/60 p-4">
          <div className="flex items-start gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center shrink-0 mt-0.5">
              <User size={14} className="text-ink-600" />
            </span>
            <p className="text-[13px] text-ink-700 leading-snug pt-1">{question}</p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-brand-black flex items-center justify-center shrink-0 mt-0.5">
              <Bot size={14} className="text-pastel-green" />
            </span>
            <p className="text-[13px] text-ink-900 font-medium leading-relaxed pt-1 whitespace-pre-line">{answer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
