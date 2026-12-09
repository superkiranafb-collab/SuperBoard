import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  Globe,
  MapPin,
  TrendingUp,
  Truck,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import AreaRanking, { type AreaFlowRow, type AreaMeta } from "@/components/AreaRanking";
import { COUNTRY_PATHS, GRATICULE_PATH, MAP_HEIGHT, MAP_WIDTH } from "@/lib/world-map-paths";
import { formatCompactINR } from "@/lib/utils";

export type MapPinPoint = {
  x: number;
  y: number;
  area: string;
  revenue: number;
  /** distributor pin when ≥1 distributor/SS in the area */
  distributor: boolean;
  superStockist: boolean;
  customers: number;
};
export type AreaStats = {
  topArea: { name: string; revenue: number } | null;
  growthPct: number | null; // null when previous period was 0 and current > 0 ("NEW")
  hasAnySales: boolean;
  revenue12: number;
  prevRevenue12: number;
  distributors: number;
  superStockists: number;
  retailLinked: number;
  distributorRoster: { name: string; city: string; isSuperStockist: boolean }[];
  unpinnedAreas: number;
  periodFrom: string;
  periodTo: string;
};

export default function SalesByAreaMap({
  pins: pinsProp,
  stats,
  ranking,
}: {
  pins: MapPinPoint[];
  stats: AreaStats;
  ranking: {
    products: { id: string; name: string }[];
    allRows: AreaFlowRow[];
    productRows: { area: string; productId: string; r: number; pr: number; o: number }[];
    meta: Record<string, AreaMeta>;
  };
}) {
  const indiaId = "356";
  // Anti-overlap: spread pins that would sit on top of each other (golden-angle nudge)
  const spread: MapPinPoint[] = pinsProp.map((p) => ({ ...p }));
  const MIN_DIST = 14;
  for (let i = 0; i < spread.length; i++) {
    for (let j = i + 1; j < spread.length; j++) {
      const dx = spread[j].x - spread[i].x;
      const dy = spread[j].y - spread[i].y;
      const d = Math.hypot(dx, dy);
      if (d < MIN_DIST) {
        const ang = j * 2.399963 + i * 0.7;
        const ux = d > 0.01 ? dx / d : Math.cos(ang);
        const uy = d > 0.01 ? dy / d : Math.sin(ang);
        const push = (MIN_DIST - d) / 2 + 0.5;
        spread[i] = { ...spread[i], x: spread[i].x - ux * push, y: spread[i].y - uy * push };
        spread[j] = { ...spread[j], x: spread[j].x + ux * push, y: spread[j].y + uy * push };
      }
    }
  }
  const pins = spread;
  const maxRev = Math.max(1, ...pins.map((p) => p.revenue));
  const pinRadius = (rev: number) => 6.5 + 8 * Math.sqrt(rev / maxRev);
  const topChips = [...pins].filter((p) => p.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 3);
  const totalAreas = Object.keys(ranking.meta).length;
  const distributors = stats.distributors + stats.superStockists;

  const growthText = !stats.hasAnySales
    ? "—"
    : stats.growthPct === null
      ? "NEW"
      : `${stats.growthPct >= 0 ? "+" : ""}${stats.growthPct.toFixed(1)}%`;
  const growthTone = !stats.hasAnySales
    ? "text-ink-400"
    : stats.growthPct === null || stats.growthPct >= 0
      ? "text-pastel-green-ink"
      : "text-pastel-red-ink";

  return (
    <Card className="mb-5 overflow-hidden p-0">
      <CardHeader
        icon={Globe}
        title="Sales by Area"
        subtitle="Keep track of all areas here"
        right={
          <Link
            href="/reports"
            className="flex items-center gap-1 text-[12px] font-extrabold text-ink-800 hover:text-ink-900 hover:underline"
          >
            Full area report <ArrowUpRight size={13} strokeWidth={2.5} />
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* ------------------------- Left: stat stack ------------------------- */}
        <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col gap-3 bg-[#fbfaff] border-r border-canvas">
          <div className="rounded-2xl bg-white border border-line/70 p-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-ink-400">
              Top Performing Area
            </p>
            <p className="mt-1.5 text-[26px] leading-7 font-black tracking-tight text-ink-900 tabular-nums">
              {stats.topArea ? formatCompactINR(stats.topArea.revenue) : "₹0"}
            </p>
            <p className="mt-0.5 text-[12px] font-semibold text-ink-500 flex items-center gap-1.5">
              <MapPin size={12} className="text-violet-600" />
              {stats.topArea ? stats.topArea.name : "No sales in 12M yet"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white border border-line/70 p-4">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-ink-400 flex items-center gap-1">
                <TrendingUp size={11} /> Revenue Growth
              </p>
              <p className={`mt-1.5 text-[22px] leading-6 font-black tracking-tight tabular-nums ${growthTone}`}>
                {growthText}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-ink-400">vs previous 12 months</p>
            </div>
            <div className="rounded-2xl bg-white border border-line/70 p-4">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-ink-400 flex items-center gap-1">
                <CalendarClock size={11} /> Period
              </p>
              <p className="mt-1.5 text-[22px] leading-6 font-black tracking-tight text-ink-900">12M</p>
              <p className="mt-0.5 text-[10px] font-semibold text-ink-400">
                {stats.periodFrom} – {stats.periodTo}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-line/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-ink-400 flex items-center gap-1">
                <Truck size={11} /> Distributors
              </p>
              <Link href="/customers" className="text-[10px] font-bold text-violet-700 hover:underline">
                Manage →
              </Link>
            </div>
            <p className="mt-1.5 text-[22px] leading-6 font-black tracking-tight text-ink-900 tabular-nums">
              {distributors}
              <span className="text-[11px] font-bold text-ink-400"> on map</span>
            </p>
            <p className="mt-0.5 text-[10px] font-semibold text-ink-400">
              {stats.distributors} distributors · {stats.superStockists} super stockists · {stats.retailLinked} linked retailers
            </p>
            {/* Roster */}
            {stats.distributorRoster.length > 0 ? (
              <ul className="mt-2.5 pt-2.5 border-t border-canvas space-y-1.5">
                {stats.distributorRoster.slice(0, 3).map((d) => (
                  <li key={d.name} className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-violet-100 text-violet-800 text-[9px] font-extrabold flex items-center justify-center shrink-0">
                      {d.name.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="text-[11px] font-bold text-ink-800 truncate">{d.name}</span>
                    <span className="ml-auto text-[10px] font-semibold text-ink-400 shrink-0">
                      {d.city}
                      {d.isSuperStockist && <span className="text-amber-600 font-bold"> · SS</span>}
                    </span>
                  </li>
                ))}
                {stats.distributorRoster.length > 3 && (
                  <li className="text-[10px] font-bold text-ink-400 pl-8">
                    + {stats.distributorRoster.length - 3} more
                  </li>
                )}
              </ul>
            ) : (
              <p className="mt-2.5 pt-2.5 border-t border-canvas text-[10px] leading-snug text-ink-400 border-dashed">
                No distributors tagged yet — mark a customer as <span className="font-bold">Distributor</span> or{" "}
                <span className="font-bold">Super Stockist</span> in Customers to pin them here.
              </p>
            )}
          </div>
        </div>

        {/* --------------------------- Right: map ---------------------------- */}
        <div className="lg:col-span-8 relative">
          <div className="relative w-full" style={{ aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` }}>
            <svg
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              className="absolute inset-0 h-full w-full"
              role="img"
              aria-label="World map with sales areas and distributor locations"
            >
              <defs>
                <radialGradient id="oceanGrad" cx="50%" cy="42%" r="75%">
                  <stop offset="0%" stopColor="#f4f3fe" />
                  <stop offset="100%" stopColor="#e9e7fa" />
                </radialGradient>
                <linearGradient id="indiaGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#c4b5fd" />
                  <stop offset="55%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
                <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor="#7c3aed" floodOpacity="0.45" />
                </filter>
              </defs>

              <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#oceanGrad)" rx="0" />
              <path d={GRATICULE_PATH} fill="none" stroke="#dcdaf1" strokeWidth="0.7" />

              {/* All countries */}
              {COUNTRY_PATHS.map((c) =>
                c.id === indiaId ? (
                  <path
                    key={c.id}
                    d={c.d}
                    fill="url(#indiaGrad)"
                    stroke="#ffffff"
                    strokeWidth="1"
                    filter="url(#softGlow)"
                  >
                    <title>India — home market</title>
                  </path>
                ) : (
                  <path key={c.id} d={c.d} fill="#e2dff3" stroke="#ffffff" strokeWidth="0.6">
                    <title>{c.name}</title>
                  </path>
                )
              )}

              {/* Area pins */}
              {pins.map((p) => {
                const r = pinRadius(p.revenue);
                const fill = p.revenue > 0 ? "#7c3aed" : "#ffffff";
                const stroke = p.revenue > 0 ? "#ffffff" : "#a5a1cf";
                return (
                  <g key={p.area}>
                    {p.revenue > 0 && (
                      <circle cx={p.x} cy={p.y} r={r + 5} fill="#7c3aed" opacity="0.18" className="pin-pulse" />
                    )}
                    <circle cx={p.x} cy={p.y} r={r} fill={fill} stroke={stroke} strokeWidth="1.6" opacity={p.revenue > 0 ? 0.95 : 0.9}>
                      <title>
                        {p.area} — {formatCompactINR(p.revenue)} · {p.customers} customer{p.customers === 1 ? "" : "s"}
                      </title>
                    </circle>
                    {(p.distributor || p.superStockist) && (
                      <circle
                        cx={p.x + r * 0.75}
                        cy={p.y - r * 0.75}
                        r="4"
                        fill={p.superStockist ? "#f59e0b" : "#10b981"}
                        stroke="#ffffff"
                        strokeWidth="1.4"
                      >
                        <title>{p.superStockist ? "Super stockist in this area" : "Distributor in this area"}</title>
                      </circle>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Dark floating chips for top 3 areas (reference style) */}
            {topChips.map((p) => (
              <div
                key={p.area}
                className="absolute z-10 pointer-events-none"
                style={{ left: `${(p.x / MAP_WIDTH) * 100}%`, top: `${(p.y / MAP_HEIGHT) * 100}%` }}
              >
                <div className="-translate-x-1/2 -translate-y-full pb-2">
                  <div className="rounded-xl bg-[#14131f] text-white px-3 py-1.5 shadow-lg whitespace-nowrap">
                    <p className="text-[10px] font-extrabold leading-3 flex items-center gap-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${p.distributor || p.superStockist ? "bg-emerald-400" : "bg-violet-400"}`} />
                      {p.area}
                    </p>
                    <p className="text-[11px] font-black tabular-nums text-white/95 mt-1">
                      {formatCompactINR(p.revenue)}
                    </p>
                  </div>
                  <div className="mx-auto w-px h-2.5 bg-[#14131f]/70" />
                </div>
              </div>
            ))}

            {/* Empty-sales ribbon */}
            {!stats.hasAnySales && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none w-max max-w-[92%]">
                <p className="rounded-full bg-[#14131f]/90 text-white text-[10px] sm:text-[11px] font-semibold px-4 py-1.5 text-center">
                  No sales in the last 12 months yet — pins show customer &amp; distributor locations.
                </p>
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 sm:px-5 py-2.5 border-t border-canvas text-[10px] font-semibold text-ink-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600" /> Sales area (pin size = revenue)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-[#a5a1cf] bg-white" /> Customers, no sales yet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Distributor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Super stockist
            </span>
            <span className="ml-auto text-ink-400">
              {totalAreas} area{totalAreas === 1 ? "" : "s"}
              {stats.unpinnedAreas > 0 ? ` · ${stats.unpinnedAreas} without map coords` : ""}
            </span>
          </div>
        </div>
      </div>

      {/* ---------------------- Ranking (client-side) ---------------------- */}
      <AreaRanking
        products={ranking.products}
        allRows={ranking.allRows}
        productRows={ranking.productRows}
        meta={ranking.meta}
      />

      <style>{`
        @keyframes pinPulse {
          0% { opacity: 0.35; transform: scale(0.8); }
          70% { opacity: 0; transform: scale(1.6); }
          100% { opacity: 0; transform: scale(1.6); }
        }
        .pin-pulse { animation: pinPulse 2.4s ease-out infinite; transform-origin: center; transform-box: fill-box; }
      `}</style>
    </Card>
  );
}
