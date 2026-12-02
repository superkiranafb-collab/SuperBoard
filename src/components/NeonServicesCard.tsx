"use client";

import { useEffect, useState } from "react";
import {
  Database,
  Box,
  Zap,
  Radio,
  Sparkles,
  KeyRound,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Card } from "@/components/ui";

export default function NeonServicesCard({
  branch,
  storageConfigured,
  realtimeConfigured,
  gatewayConfigured,
}: {
  branch: string;
  storageConfigured: boolean;
  realtimeConfigured: boolean;
  gatewayConfigured: boolean;
}) {
  const [hello, setHello] = useState<{ state: "loading" | "ok" | "fail"; text: string }>({
    state: "loading",
    text: "Pinging…",
  });

  useEffect(() => {
    fetch("/api/functions/hello")
      .then((r) => r.json())
      .then((d) =>
        setHello(
          d.ok
            ? { state: "ok", text: `HTTP ${d.status} · ${d.ms} ms · “${d.body}”` }
            : { state: "fail", text: d.error || `HTTP ${d.status ?? "?"} · ${d.ms ?? "?"} ms` }
        )
      )
      .catch(() => setHello({ state: "fail", text: "Unreachable" }));
  }, []);

  const rows = [
    {
      icon: Database,
      name: "Postgres",
      detail: `Lakebase · branch ${branch} · Prisma via pooled connection`,
      ok: true,
      status: "Connected",
    },
    {
      icon: KeyRound,
      name: "Neon Auth",
      detail: "Managed Better Auth provisioned · app sessions remain SuperGate JWT",
      ok: true,
      status: "Provisioned",
    },
    {
      icon: Zap,
      name: "Functions",
      detail: hello.text,
      ok: hello.state !== "fail",
      status: hello.state === "ok" ? "Live" : hello.state === "loading" ? "…" : "Down",
    },
    {
      icon: Box,
      name: "Object Storage",
      detail: storageConfigured
        ? "AWS_* credentials injected · private bucket uploads"
        : "AWS_* env vars missing",
      ok: storageConfigured,
      status: storageConfigured ? "Ready" : "Missing env",
    },
    {
      icon: Radio,
      name: "Realtime",
      detail: realtimeConfigured
        ? "Secret injected · powering the live order feed on Dashboard"
        : "NEON_REALTIME_SECRET missing",
      ok: realtimeConfigured,
      status: realtimeConfigured ? "Enabled" : "Missing env",
    },
    {
      icon: Sparkles,
      name: "AI Gateway",
      detail: gatewayConfigured
        ? "Token injected · models enable once the org buys prepaid credits"
        : "NEON_AI_GATEWAY_TOKEN missing",
      ok: gatewayConfigured,
      status: gatewayConfigured ? "Needs credits" : "Missing env",
    },
  ];

  return (
    <Card className="xl:col-span-2 p-6">
      <h2 className="font-bold text-ink-900">Neon services</h2>
      <p className="text-xs text-ink-500 mb-4">
        Everything provisioned by <code>neon deploy</code> from <code>neon.ts</code>, and how this
        app uses it right now.
      </p>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {rows.map(({ icon: Icon, name, detail, ok, status }) => (
          <li key={name} className="flex items-start gap-3 rounded-2xl border border-line p-3">
            <span className="w-9 h-9 rounded-xl bg-canvas flex items-center justify-center text-ink-500 shrink-0">
              <Icon size={17} strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="text-[12px] font-extrabold text-ink-900">{name}</span>
                {ok ? (
                  <CheckCircle2 size={12} className="text-pastel-green-ink" />
                ) : (
                  <AlertCircle size={12} className="text-pastel-red-ink" />
                )}
                <span className="text-[9px] font-extrabold uppercase tracking-widest text-ink-400">
                  {status}
                </span>
              </span>
              <span className="block text-[11px] text-ink-500 leading-snug mt-1 break-words">
                {detail}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
