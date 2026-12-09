"use client";
import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { Globe2, RefreshCw } from "lucide-react";
import type { GlobeSnapshot } from "@/lib/globe-types";
import { formatCurrency } from "@/lib/utils";
const Scene = dynamic(() => import("./CustomerGlobeScene"), { ssr: false, loading: () => <div className="h-full flex items-center justify-center text-violet-200 animate-pulse">Loading interactive globe…</div> });
class GlobeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <div className="h-full flex items-center justify-center p-8 text-center text-violet-200">3D graphics are unavailable on this device. Your live customer and sales data is still listed below.</div> : this.props.children; }
}
export default function LiveCustomerGlobe() {
  const [data, setData] = useState<GlobeSnapshot | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let disposed = false;
    let busy = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch("/api/dashboard/globe", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("refresh");
        const next: GlobeSnapshot = await response.json();
        if (!disposed) { setData(next); setError(false); }
      } catch { if (!disposed) setError(true); }
      finally { busy = false; }
    };
    void refresh();
    const timer = setInterval(refresh, 15000);
    const focus = () => { void refresh(); };
    window.addEventListener("focus", focus); document.addEventListener("visibilitychange", focus);
    return () => { disposed = true; controller.abort(); clearInterval(timer); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", focus); };
  }, [revision]);
  return <section className="mb-5 overflow-hidden rounded-2xl border border-line bg-white shadow-card" aria-label="Live sales and customer globe">
    <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-line">
      <span className="rounded-xl bg-violet-50 p-2.5 text-violet-600"><Globe2 size={20} /></span>
      <div className="mr-auto"><h2 className="text-base font-extrabold text-ink-900">Live Sales & Customer Globe</h2><p className="text-xs text-ink-400">Real customer locations · sales in the last 12 months</p></div>
      <span role="status" className={`text-xs font-semibold ${error ? "text-amber-600" : "text-emerald-600"}`}>
        <span className={`inline-block mr-1.5 h-2 w-2 rounded-full ${error ? "bg-amber-400" : "bg-emerald-400 animate-pulse"}`} />
        {error ? "Refresh failed · retrying" : data ? "Auto-refresh · 15s" : "Connecting…"}
      </span>
      <button type="button" onClick={() => setRevision(v => v+1)} aria-label="Refresh globe" className="rounded-lg border border-line p-2 hover:bg-violet-50"><RefreshCw size={15} /></button>
    </div>
    <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
      <div className="relative h-[380px] sm:h-[490px] overflow-hidden" style={{ background: "radial-gradient(ellipse at 50% 45%, #302153 0%, #100e22 57%, #080912 100%)" }}>
        {data ? <GlobeBoundary><Scene data={data} /></GlobeBoundary> : <div className="h-full flex items-center justify-center text-violet-200">{error ? "Unable to load globe data. Retrying automatically…" : "Loading customer locations…"}</div>}
        <span className="absolute left-4 bottom-4 pointer-events-none text-[11px] text-violet-200/70">Drag to explore · city-level locations</span>
      </div>
      <div className="p-5 flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          {[["12M Sales", data ? formatCurrency(data.revenue) : "—"], ["Orders", data?.orders ?? "—"], ["Customers", data?.customers ?? "—"], ["Distributors / SS", data?.distributors ?? "—"]].map(([label,value]) => <div key={label} className="rounded-xl border border-line bg-canvas/50 p-3"><p className="text-[10px] uppercase tracking-wide text-ink-400 font-bold">{label}</p><p className="mt-1 text-lg font-extrabold text-ink-900">{value}</p></div>)}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-ink-500">{[["#60a5fa","Customer"],["#c4b5fd","Sales"],["#34d399","Distributor"],["#fbbf24","Super stockist"]].map(([color,label]) => <span key={label}><i className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: color }} />{label}</span>)}</div>
        <p className="text-[11px] text-ink-400">Pulses show mapped customer locations, not new orders. Moving arcs show actual distributor-to-customer sales links.</p>
        {data && data.orders === 0 && <p className="rounded-lg bg-violet-50 p-3 text-xs text-violet-700">No sales in this period yet. Customer locations are shown; sales arcs will appear when linked orders exist.</p>}
        {!!data?.unmapped && <p className="text-xs text-amber-700">{data.unmapped} customer(s) have an unknown or missing city. Their sales remain included in totals.</p>}
        <div className="max-h-44 overflow-y-auto divide-y divide-line" aria-label="Mapped customer sales">
          {data?.points.map(p => <div key={p.id} className="py-2 flex gap-2 justify-between text-xs"><div className="min-w-0"><p className="font-bold text-ink-900 truncate">{p.name}</p><p className="text-ink-400">{p.city} · {p.orders} orders</p></div><span className="font-bold whitespace-nowrap">{formatCurrency(p.revenue)}</span></div>)}
          {data && !data.points.length && <p className="text-xs text-ink-400">No mapped customer locations yet.</p>}
        </div>
        {data && <p className="mt-auto text-[10px] text-ink-400">Last successful refresh: {new Date(data.updatedAt).toLocaleTimeString("en-IN")}</p>}
      </div>
    </div>
  </section>;
}
