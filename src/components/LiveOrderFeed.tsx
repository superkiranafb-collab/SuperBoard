"use client";

import { useEffect, useState } from "react";
import {
  createRealtimeClient,
  type RealtimeClient,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import { Radio } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { formatCurrency } from "@/lib/utils";
import type { LiveOrderRow } from "@/lib/realtime";

function LiveTable({ sealed }: { sealed: SealedLiveQuery<LiveOrderRow> }) {
  const refreshQuery = () =>
    fetch("/api/realtime/seal", { method: "POST" }).then((r) => r.json().then((d) => d.sealed));

  const { data, status } = useLiveQuery(sealed, { refreshQuery });

  if (status === "error") {
    return <p className="px-5 pb-5 text-[12px] text-ink-500">Live updates stopped.</p>;
  }
  if (!data) {
    return <p className="px-5 pb-5 text-[12px] text-ink-500 animate-pulse">Connecting…</p>;
  }
  return (
    <ul className="px-3 pb-4 pt-1">
      {data.map((o) => (
        <li
          key={o.id}
          className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-canvas/60 transition"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-extrabold text-ink-900 truncate">
              {o.customer_name}
            </span>
            <span className="block text-[10.5px] text-ink-500">
              {o.number} · {o.date}
            </span>
          </span>
          <span className="text-right shrink-0">
            <span className="block text-[12px] font-extrabold text-ink-900">
              {formatCurrency(Number(o.total) || 0)}
            </span>
            <span className="block text-[9.5px] font-bold uppercase tracking-wide text-ink-400">
              {o.status}
            </span>
          </span>
        </li>
      ))}
      {data.length === 0 && (
        <li className="text-[12px] text-ink-500 text-center py-6">No orders yet.</li>
      )}
    </ul>
  );
}

export default function LiveOrderFeed({ className = "" }: { className?: string }) {
  const [client, setClient] = useState<RealtimeClient | null>(null);
  const [sealed, setSealed] = useState<SealedLiveQuery<LiveOrderRow> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/realtime/seal", { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d.sealed && d.url) {
          setSealed(d.sealed);
          setClient(createRealtimeClient({ url: d.url }));
        } else {
          setFailed(true);
        }
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Card className={className}>
      <CardHeader
        icon={Radio}
        title="Live Orders"
        subtitle="Neon Realtime · pushes on every commit"
        right={
          <span className="inline-flex items-center gap-1.5 px-2 h-6 rounded-full bg-pastel-green text-pastel-green-ink text-[9.5px] font-extrabold uppercase tracking-widest">
            <span className="w-1.5 h-1.5 rounded-full bg-pastel-green-ink animate-pulse" />
            Live
          </span>
        }
      />
      {failed ? (
        <p className="px-5 pb-5 pt-2 text-[12px] text-ink-500">
          Realtime is not configured on this deployment.
        </p>
      ) : client && sealed ? (
        <RealtimeProvider client={client}>
          <LiveTable sealed={sealed} />
        </RealtimeProvider>
      ) : (
        <p className="px-5 pb-5 pt-2 text-[12px] text-ink-500 animate-pulse">Sealing live query…</p>
      )}
    </Card>
  );
}
