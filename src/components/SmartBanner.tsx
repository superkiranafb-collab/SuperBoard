"use client";

import { useState } from "react";
import { Sparkles, TriangleAlert, X } from "lucide-react";
import Link from "next/link";

export default function SmartBanner({
  message,
  tone,
}: {
  message: string;
  tone: "growth" | "warning";
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const Icon = tone === "growth" ? Sparkles : TriangleAlert;

  return (
    <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-brand-black text-white pl-4 pr-2.5 py-3">
      <Icon size={15} className="text-pastel-green shrink-0" />
      <p className="text-[12px] font-semibold leading-snug">
        {tone === "warning" ? (
          <Link href="/inventory" className="hover:underline">
            {message}
          </Link>
        ) : (
          message
        )}
      </p>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss"
        className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  );
}
