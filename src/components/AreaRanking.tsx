"use client";

import { useMemo, useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { formatCompactINR, formatNumber } from "@/lib/utils";

export type AreaFlowRow = { area: string; r: number; pr: number; o: number };
export type AreaMeta = { c: number; d: number; ss: number; ret: number };
export type AreaRow = AreaFlowRow & AreaMeta & { share: number; growth: number | null };

function pctChange(cur: number, prev: number): number | null {
  if (prev === 0) return cur > 0 ? null : 0; // null => "new"
  return ((cur - prev) / prev) * 100;
}

/**
 * Ranked area table with working Product filter + Top 5 / All areas toggle.
 * Rows are pre-aggregated on the server; share & growth are derived here.
 */
export default function AreaRanking({
  products,
  allRows,
  productRows,
  meta,
}: {
  products: { id: string; name: string }[];
  allRows: AreaFlowRow[];
  productRows: { area: string; productId: string; r: number; pr: number; o: number }[];
  meta: Record<string, AreaMeta>;
}) {
  const [productId, setProductId] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);

  const rows: AreaRow[] = useMemo(() => {
    let base: AreaFlowRow[];
    if (productId === "all") {
      base = [...allRows];
    } else {
      // merge product rows per area
      const byArea = new Map<string, AreaFlowRow>();
      for (const r of productRows) {
        if (r.productId !== productId) continue;
        const cur = byArea.get(r.area) || { area: r.area, r: 0, pr: 0, o: 0 };
        cur.r += r.r;
        cur.pr += r.pr;
        cur.o += r.o;
        byArea.set(r.area, cur);
      }
      base = [...byArea.values()];
    }
    // include areas that have customers but no sales for the selected product
    const seen = new Set(base.map((r) => r.area));
    for (const area of Object.keys(meta)) {
      if (!seen.has(area)) base.push({ area, r: 0, pr: 0, o: 0 });
    }
    const total = base.reduce((s, r) => s + r.r, 0);
    return base
      .map((r) => {
        const m = meta[r.area] || { c: 0, d: 0, ss: 0, ret: 0 };
        return {
          ...r,
          ...m,
          share: total > 0 ? (r.r / total) * 100 : 0,
          growth: pctChange(r.r, r.pr),
        };
      })
      .sort((a, b) => b.r - a.r || b.c - a.c || a.area.localeCompare(b.area));
  }, [productId, showAll, allRows, productRows, meta]);

  const visible = showAll ? rows : rows.slice(0, 5);
  const totalRevenue = rows.reduce((s, r) => s + r.r, 0);
  const totalOrders = rows.reduce((s, r) => s + r.o, 0);
  const hidden = rows.length - visible.length;

  return (
    <div className="border-t border-canvas">
      <div className="flex flex-wrap items-center gap-2 px-4 sm:px-5 pt-4 pb-2">
        <div className="flex items-center gap-2 mr-auto">
          <MapPin size={15} className="text-ink-400" />
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-400">
            Area ranking <span className="text-ink-300">· 12M</span>
          </p>
          <span className="text-[10px] font-bold text-ink-400 bg-canvas rounded-full px-2 py-0.5">
            {rows.length} area{rows.length === 1 ? "" : "s"}
          </span>
        </div>

        {/* Product filter */}
        <div className="relative">
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            aria-label="Filter by product"
            className="appearance-none h-9 pl-3 pr-8 rounded-xl border border-line bg-white text-[12px] font-semibold text-ink-800 outline-none focus:border-brand-emerald cursor-pointer"
          >
            <option value="all">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
        </div>

        {/* Top 5 / All toggle */}
        <div className="flex items-center rounded-xl border border-line bg-canvas p-1">
          {([
            { key: false, label: "Top Areas" },
            { key: true, label: "All Areas" },
          ] as const).map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => setShowAll(t.key)}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition ${
                showAll === t.key ? "bg-white text-ink-900 shadow-card" : "text-ink-500 hover:text-ink-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[12px]">
          <thead>
            <tr className="text-left text-[9px] font-extrabold uppercase tracking-wider text-ink-400 border-y border-canvas">
              <th className="px-4 sm:px-5 py-2 w-8">#</th>
              <th className="py-2 pr-2">Area</th>
              <th className="py-2 pr-2 text-right">Revenue</th>
              <th className="py-2 pr-2 text-right">Orders</th>
              <th className="py-2 pr-2 text-right">Customers</th>
              <th className="py-2 pr-2 text-right">Distributors</th>
              <th className="py-2 pr-4 sm:pr-5">Share</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={r.area} className="border-b border-canvas last:border-0 hover:bg-canvas/50 transition">
                <td className="px-4 sm:px-5 py-2.5 text-ink-400 font-bold">{i + 1}</td>
                <td className="py-2.5 pr-2">
                  <span className="font-bold text-ink-900">{r.area}</span>
                </td>
                <td className="py-2.5 pr-2 text-right font-extrabold tabular-nums text-ink-900">
                  {formatCompactINR(r.r)}
                </td>
                <td className="py-2.5 pr-2 text-right tabular-nums text-ink-600">{formatNumber(r.o)}</td>
                <td className="py-2.5 pr-2 text-right tabular-nums text-ink-600">{r.c}</td>
                <td className="py-2.5 pr-2 text-right tabular-nums">
                  {r.d + r.ss > 0 ? (
                    <span className="font-bold text-ink-900">
                      {r.d + r.ss}
                      {r.ss > 0 && <span className="text-[10px] text-amber-600 font-bold"> ·{r.ss} SS</span>}
                    </span>
                  ) : (
                    <span className="text-ink-400">—</span>
                  )}
                </td>
                <td className="py-2.5 pr-4 sm:pr-5 w-40">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-canvas overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-violet-400 to-violet-600"
                        style={{ width: `${Math.min(100, r.share)}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-ink-500 tabular-nums w-9 text-right">
                      {r.share.toFixed(0)}%
                    </span>
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[12px] text-ink-500">
                  No areas with sales for this product yet.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-ink-900/10 text-[11px]">
                <td className="px-4 sm:px-5 py-2 text-ink-400 font-extrabold uppercase tracking-wide" colSpan={2}>
                  Total · {rows.length} area{rows.length === 1 ? "" : "s"}
                </td>
                <td className="py-2 pr-2 text-right font-black tabular-nums">{formatCompactINR(totalRevenue)}</td>
                <td className="py-2 pr-2 text-right font-bold tabular-nums text-ink-600">{formatNumber(totalOrders)}</td>
                <td className="py-2 pr-2 text-right text-ink-400" colSpan={3}>
                  100% share
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="w-full text-center text-[11px] font-bold text-violet-700 hover:text-violet-900 py-2 border-t border-canvas transition"
        >
          + {hidden} more area{hidden === 1 ? "" : "s"} — show all
        </button>
      )}
    </div>
  );
}
