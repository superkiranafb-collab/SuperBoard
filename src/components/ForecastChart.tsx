import { formatCompactINR, formatCurrency } from "@/lib/utils";

export type ChartPoint = { label: string; value: number };
export type ForecastPoint = { label: string; value: number; upper: number; lower: number };

/**
 * Dependency-free SVG chart: solid line = actual weekly revenue,
 * dashed line + shaded band = AI projection (±1.28σ residual band).
 */
export default function ForecastChart({
  actual,
  forecast,
}: {
  actual: ChartPoint[];
  forecast: ForecastPoint[];
}) {
  const W = 760;
  const H = 250;
  const PAD = { l: 54, r: 12, t: 16, b: 34 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;

  const all = [...actual.map((p) => p.value), ...forecast.flatMap((p) => [p.upper, p.lower])];
  const maxY = Math.max(...all, 1) * 1.08;
  const total = actual.length + forecast.length;
  const x = (i: number) => PAD.l + (total <= 1 ? innerW / 2 : (i / (total - 1)) * innerW);
  const y = (v: number) => PAD.t + innerH - (Math.max(0, v) / maxY) * innerH;

  const actualPts = actual.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const fcX0 = actual.length - 1; // forecast line starts at last actual point
  const fcValues = [
    actual.length > 0 ? actual[actual.length - 1].value : 0,
    ...forecast.map((p) => p.value),
  ];
  const fcPts = fcValues.map((v, i) => `${x(fcX0 + i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const upperPts = [
    ...(actual.length > 0 ? [{ label: "", value: actual[actual.length - 1].value, upper: actual[actual.length - 1].value, lower: actual[actual.length - 1].value }] : []),
    ...forecast,
  ];
  const band =
    upperPts.map((p, i) => `${x(fcX0 + i).toFixed(1)},${y(p.upper).toFixed(1)}`).join(" ") +
    " " +
    upperPts.map((p, i) => `${x(fcX0 + i).toFixed(1)},${y(p.lower).toFixed(1)}`).reverse().join(" ");

  const gridYs = [0.25, 0.5, 0.75, 1].map((f) => f * maxY);
  const dividerX = x(actual.length - 1) + (total > 1 ? (innerW / (total - 1)) / 2 : 0);

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
        role="img"
        aria-label="Weekly revenue: actuals and AI projection"
      >
        {/* gridlines + y labels */}
        {gridYs.map((v, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#e6e8ee" strokeDasharray="3 4" strokeWidth="1" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#8a8f9e" fontWeight={700}>
              {formatCompactINR(v)}
            </text>
          </g>
        ))}
        {/* baseline */}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="#d4d7df" strokeWidth="1.4" />

        {/* forecast band */}
        <polygon points={band} fill="#10b981" fillOpacity="0.12" />

        {/* today divider */}
        <line x1={dividerX} x2={dividerX} y1={PAD.t} y2={PAD.t + innerH} stroke="#111318" strokeOpacity="0.35" strokeDasharray="5 5" strokeWidth="1.2" />
        <text x={dividerX} y={PAD.t - 4} textAnchor="middle" fontSize="9" fill="#111318" fillOpacity="0.55" fontWeight={800} letterSpacing="1.5">
          TODAY
        </text>

        {/* actual line */}
        {actual.length > 1 && (
          <polyline points={actualPts} fill="none" stroke="#111318" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {/* forecast line */}
        <polyline points={fcPts} fill="none" stroke="#059669" strokeWidth="2.4" strokeDasharray="7 5" strokeLinejoin="round" strokeLinecap="round" />

        {/* last actual dot */}
        {actual.length > 0 && (
          <circle cx={x(actual.length - 1)} cy={y(actual[actual.length - 1].value)} r="3.6" fill="#111318" />
        )}
      </svg>

      {/* legend */}
      <div className="flex flex-wrap items-center gap-4 px-2 pb-1 -mt-1">
        <span className="flex items-center gap-2 text-[11px] font-semibold text-ink-600">
          <span className="inline-block w-5 h-[3px] bg-ink-900 rounded-full" /> Actual weekly revenue
        </span>
        <span className="flex items-center gap-2 text-[11px] font-semibold text-ink-600">
          <span className="inline-block w-5 border-t-[3px] border-dashed border-emerald-600" /> AI projection
        </span>
        <span className="flex items-center gap-2 text-[11px] font-semibold text-ink-600">
          <span className="inline-block w-4 h-3 rounded-sm bg-emerald-500/15 border border-emerald-500/30" /> ±1.28σ band (~80%)
        </span>
        <span className="ml-auto text-[10px] text-ink-400">
          Peak projection {formatCurrency(Math.max(...forecast.map((p) => p.value)))}
        </span>
      </div>
    </div>
  );
}
