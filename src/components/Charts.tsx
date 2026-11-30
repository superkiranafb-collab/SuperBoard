/* Pure SVG charts — safe to render on the server. */

const compactINR = (n: number) =>
  "₹" + new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export function BarsChart({
  data,
}: {
  data: { label: string; value: number }[];
}) {
  const W = 640;
  const H = 240;
  const PAD_X = 34;
  const PAD_TOP = 14;
  const PAD_BOTTOM = 30;
  const max = Math.max(...data.map((d) => d.value), 1);
  const niceMax = Math.ceil(max / 40000) * 40000 || max;
  const ticks = [0, 0.33, 0.66, 1];
  const innerH = H - PAD_TOP - PAD_BOTTOM;
  const barW = Math.min(44, (W - PAD_X * 2) / (data.length * 1.9));
  const step = (W - PAD_X * 2) / data.length;
  const maxValue = Math.max(...data.map((d) => d.value));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto"
      role="img"
      aria-label="Sales over time"
    >
      {/* dashed gridlines + y labels */}
      {ticks.map((f) => {
        const y = PAD_TOP + innerH * (1 - f);
        return (
          <g key={f}>
            <line
              x1={PAD_X}
              x2={W - 6}
              y1={y}
              y2={y}
              stroke="#E2E8F0"
              strokeDasharray="4 5"
            />
            <text x={PAD_X - 6} y={y + 3.5} textAnchor="end" fontSize="9" fill="#8CA0B8">
              {f === 0 ? "0" : compactINR(niceMax * f).replace("₹", "₹")}
            </text>
          </g>
        );
      })}

      {data.map((d, i) => {
        const h = Math.max(4, (d.value / niceMax) * innerH);
        const x = PAD_X + step * i + step / 2 - barW / 2;
        const y = PAD_TOP + innerH - h;
        const isMax = d.value === maxValue && d.value > 0;
        return (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={barW / 2.6}
              fill={isMax ? "#12B76A" : "#D9E9F7"}
            />
            <text
              x={x + barW / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              fontWeight={isMax ? 800 : 500}
              fill={isMax ? "#0B1526" : "#5B6B83"}
            >
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function GoalGauge({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  // Semicircle arc: radius 70, centered at (90, 86)
  const R = 66;
  const CX = 90;
  const CY = 88;
  const arc = (from: number, to: number) => {
    // angles in degrees, 180 = left, 0 = right (semicircle top half)
    const a1 = ((180 - (from * 180) / 100) * Math.PI) / 180;
    const a2 = ((180 - (to * 180) / 100) * Math.PI) / 180;
    const x1 = CX + R * Math.cos(a1);
    const y1 = CY - R * Math.sin(a1);
    const x2 = CX + R * Math.cos(a2);
    const y2 = CY - R * Math.sin(a2);
    const large = to - from > 50 ? 1 : 0;
    return `M ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2}`;
  };
  return (
    <svg viewBox="0 0 180 108" className="w-44 h-auto" role="img" aria-label={`Sales goal ${clamped}%`}>
      <path d={arc(0, 100)} stroke="#E8EEF6" strokeWidth="17" fill="none" strokeLinecap="round" />
      {clamped > 0 && (
        <path
          d={arc(0, clamped)}
          stroke="#12B76A"
          strokeWidth="17"
          fill="none"
          strokeLinecap="round"
        />
      )}
      <text x="90" y="76" textAnchor="middle" fontSize="26" fontWeight="800" fill="#0B1526">
        {Math.round(clamped)}%
      </text>
      <text x="90" y="97" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#5B6B83">
        Sales goal
      </text>
    </svg>
  );
}

export function DonutChart({
  data,
}: {
  data: { label: string; value: number; color: string }[];
}) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 140 140" className="w-36 h-36 shrink-0" role="img" aria-label="Category share">
        <circle cx="70" cy="70" r={R} fill="none" stroke="#F1F5F9" strokeWidth="18" />
        {data.map((d) => {
          const frac = d.value / total;
          const dash = frac * C;
          const el = (
            <circle
              key={d.label}
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke={d.color}
              strokeWidth="18"
              strokeDasharray={`${dash} ${C - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += dash;
          return el;
        })}
        <text x="70" y="66" textAnchor="middle" fontSize="15" fontWeight="800" fill="#0B1526">
          {total}
        </text>
        <text x="70" y="82" textAnchor="middle" fontSize="9" fill="#5B6B83">
          items sold
        </text>
      </svg>
      <ul className="space-y-2.5 text-sm">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: d.color }}
            />
            <span className="text-ink-600">{d.label}</span>
            <span className="ml-auto font-bold text-ink-900 pl-4">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
