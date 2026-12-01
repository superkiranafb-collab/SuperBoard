import {
  Sparkles,
  TrendingUp,
  ShoppingCart,
  ShieldCheck,
  CalendarRange,
  Info,
  AlertTriangle,
  CircleCheck,
  TriangleAlert,
  InfoIcon,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  Badge,
  TableWrap,
  Th,
  Td,
  btnSecondary,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import ForecastChart from "@/components/ForecastChart";
import AskAiBox from "@/components/AskAiBox";
import { weeklySeries, buildForecast, weeklyDemand } from "@/lib/forecast";
import { buildInsights, type Insight } from "@/lib/insights";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function InsightIcon({ tone }: { tone: Insight["tone"] }) {
  const map = {
    emerald: { Icon: CircleCheck, cls: "text-pastel-green-ink bg-pastel-green" },
    amber: { Icon: TriangleAlert, cls: "text-pastel-amber-ink bg-pastel-amber" },
    rose: { Icon: AlertTriangle, cls: "text-pastel-red-ink bg-pastel-red" },
    blue: { Icon: InfoIcon, cls: "text-pastel-blue-ink bg-pastel-blue" },
  } as const;
  const { Icon, cls } = map[tone];
  return (
    <span className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", cls)}>
      <Icon size={16} />
    </span>
  );
}

export default async function AiInsightsPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "ai")) redirect("/dashboard");

  const now = new Date();
  const d26w = new Date(now.getTime() - 27 * 7 * 24 * 60 * 60 * 1000);
  const d90 = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const d180 = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
  const d45 = new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000);
  const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    orders26w,
    orders90,
    ordersPrev90,
    items90,
    products,
    pendingOrders,
    pendingAging7,
    unpaidAgg,
    attendance30d,
    olderBuyers,
    recentBuyers,
  ] = await Promise.all([
    db.order.findMany({
      where: { date: { gte: d26w }, status: { not: "Cancelled" } },
      select: { date: true, total: true },
    }),
    db.order.findMany({
      where: { date: { gte: d90 }, status: { not: "Cancelled" } },
      select: { date: true, total: true, customerId: true },
    }),
    db.order.findMany({
      where: { date: { gte: d180, lt: d90 }, status: { not: "Cancelled" } },
      select: { date: true, total: true },
    }),
    db.orderItem.findMany({
      where: { order: { date: { gte: d90 }, status: { not: "Cancelled" } } },
      select: {
        productId: true,
        qty: true,
        total: true,
        order: { select: { date: true } },
        product: { select: { name: true } },
      },
    }),
    db.product.findMany({
      select: { id: true, name: true, sku: true, unit: true, stock: true, reorderLevel: true },
    }),
    db.order.count({ where: { status: { in: ["Pending", "Confirmed", "Processing"] } } }),
    db.order.count({
      where: { status: { in: ["Pending", "Confirmed", "Processing"] }, date: { lt: d7 } },
    }),
    db.order.aggregate({
      where: { status: { not: "Cancelled" }, paymentStatus: "Unpaid" },
      _sum: { total: true },
      _count: true,
    }),
    db.attendance.findMany({ where: { date: { gte: d30 } }, select: { status: true } }),
    db.order.findMany({
      where: { date: { gte: d180, lt: d45 }, status: { not: "Cancelled" } },
      select: { customerId: true },
      distinct: ["customerId"],
    }),
    db.order.findMany({
      where: { date: { gte: d45 }, status: { not: "Cancelled" } },
      select: { customerId: true },
      distinct: ["customerId"],
    }),
  ]);

  /* ---------- forecast models over 26 weeks ---------- */
  const weekBuckets = weeklySeries(orders26w, 26);
  const weeklyValues = weekBuckets.map((w) => w.value);
  const forecast = buildForecast(weeklyValues, 12);

  const weeklyOrderCounts = (() => {
    const counts = new Map<string, number>();
    const dow = (now.getDay() + 6) % 7;
    const cs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
    const first = cs.getTime() - 25 * 7 * 24 * 60 * 60 * 1000;
    for (const o of orders26w) {
      const idx = Math.floor((o.date.getTime() - first) / (7 * 24 * 60 * 60 * 1000));
      counts.set(String(idx), (counts.get(String(idx)) || 0) + 1);
    }
    return Array.from({ length: 26 }, (_, i) => counts.get(String(i)) || 0);
  })();
  const ordersForecast = buildForecast(weeklyOrderCounts, 12);

  /* ---------- confidence label ---------- */
  const nonzeroWeeks = weeklyValues.filter((v) => v > 0).length;
  const confidence = nonzeroWeeks >= 16 ? "High" : nonzeroWeeks >= 8 ? "Moderate" : "Low";

  /* ---------- insight inputs ---------- */
  const revenue90 = orders90.reduce((s, o) => s + o.total, 0);
  const revenuePrev90 = ordersPrev90.reduce((s, o) => s + o.total, 0);
  const aovNow = orders90.length > 0 ? revenue90 / orders90.length : 0;
  const aovPrev = ordersPrev90.length > 0 ? revenuePrev90 / ordersPrev90.length : 0;

  const weekdayRevenue = new Array(7).fill(0);
  for (const o of orders90) weekdayRevenue[o.date.getDay()] += o.total;
  let bestWeekday: { label: string; revenue: number } | null = null;
  weekdayRevenue.forEach((rev, i) => {
    if (!bestWeekday || rev > bestWeekday.revenue) bestWeekday = { label: WEEKDAYS[i], revenue: rev };
  });
  if (bestWeekday && (bestWeekday as { revenue: number }).revenue === 0) bestWeekday = null;

  const productTotals = new Map<string, { name: string; revenue: number }>();
  for (const it of items90) {
    const cur = productTotals.get(it.productId) || { name: it.product.name, revenue: 0 };
    cur.revenue += it.total;
    productTotals.set(it.productId, cur);
  }
  const totalItemRevenue = Array.from(productTotals.values()).reduce((s, p) => s + p.revenue, 0);
  const topItem = Array.from(productTotals.values()).sort((a, b) => b.revenue - a.revenue)[0];
  const topProductShare =
    topItem && totalItemRevenue > 0
      ? { name: topItem.name, share: (topItem.revenue / totalItemRevenue) * 100 }
      : null;

  const lowStockCount = products.filter((p) => p.stock <= (p.reorderLevel || 0)).length;

  let absenteeismRate: number | null = null;
  if (attendance30d.length > 0) {
    const bad = attendance30d.filter((r) => r.status === "Absent" || r.status === "Leave").length;
    absenteeismRate = bad / attendance30d.length;
  }

  const recentIds = new Set(recentBuyers.map((b) => b.customerId));
  const churnedCustomers = olderBuyers.filter((b) => !recentIds.has(b.customerId)).length;

  const insights = buildInsights({
    revenue90,
    revenuePrev90,
    orders90: orders90.length,
    aovNow,
    aovPrev,
    bestWeekday,
    topProductShare,
    pendingOrders,
    pendingAging7,
    unpaidOrders: unpaidAgg._count,
    unpaidValue: unpaidAgg._sum.total ?? 0,
    lowStockCount,
    absenteeismRate,
    churnedCustomers,
  });

  /* ---------- smart restock (30-day projected demand) ---------- */
  const productById = new Map(products.map((p) => [p.id, p]));
  const demandItems = items90
    .filter((it) => it.order.date.getTime() >= now.getTime() - 12 * 7 * 24 * 60 * 60 * 1000)
    .map((it) => ({ productId: it.productId, qty: it.qty, date: it.order.date }));
  const demandMap = weeklyDemand(demandItems, 12);

  const restock = Array.from(demandMap.entries())
    .map(([productId, weeks]) => {
      const p = productById.get(productId)!;
      const last4 = weeks.slice(-4);
      const weeklyAvg = weeks.reduce((s, v) => s + v, 0) / weeks.length;
      const recentAvg = last4.reduce((s, v) => s + v, 0) / last4.length;
      const projected30 = (recentAvg * 30) / 7;
      const dailyRate = recentAvg / 7;
      const daysCover = dailyRate > 0 ? p.stock / dailyRate : Infinity;
      const suggested = Math.max(0, Math.ceil(projected30 * 1.25 - p.stock));
      return { ...p, weeklyAvg, projected30, daysCover, suggested };
    })
    .filter((r) => r.projected30 > 0)
    .sort((a, b) => b.projected30 - a.projected30)
    .slice(0, 10);

  /* ---------- forecast CSV ---------- */
  const forecastCsv = forecast.points.map((p, i) => ({
    Week: `W+${i + 1} (from ${p.label})`,
    "Projected revenue": Math.round(p.value),
    "Lower (80% band)": Math.round(p.lower),
    "Upper (80% band)": Math.round(p.upper),
  }));

  const modelDescription =
    forecast.model === "WMA4"
      ? "Weighted moving average (recent weeks weighted heaviest)"
      : forecast.model === "TREND"
        ? "Least-squares linear trend"
        : "50/50 blend of WMA and trend";

  return (
    <div>
      <PageHeader
        eyebrow="Intelligence"
        title="AI Insights"
        subtitle="Forecasting, anomaly detection and a data assistant — computed live on your ERP."
        action={
          <span className="inline-flex items-center gap-2 rounded-full bg-pastel-green text-pastel-green-ink text-[10px] font-extrabold uppercase tracking-wide px-3 py-1.5">
            <Sparkles size={12} /> Runs locally · no external AI calls
          </span>
        }
      />

      {/* ============ KPI strip ============ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Projected next 30 days"
          value={forecast.weeklyAvg > 0 || nonzeroWeeks > 0 ? formatCurrency(forecast.next30Days) : "—"}
          sub={`${forecast.model} model`}
          icon={TrendingUp}
          tone="emerald"
        />
        <StatCard
          label="Projected next 90 days"
          value={forecast.weeklyAvg > 0 || nonzeroWeeks > 0 ? formatCurrency(forecast.next90Days) : "—"}
          sub={confidence === "Low" ? "directional only" : `${confidence.toLowerCase()} confidence`}
          icon={CalendarRange}
          tone="blue"
        />
        <StatCard
          label="Projected orders · 30d"
          value={`≈ ${formatNumber(Math.round(ordersForecast.next30Days))}`}
          sub="from weekly order volume"
          icon={ShoppingCart}
          tone="indigo"
        />
        <StatCard
          label="Forecast confidence"
          value={confidence}
          sub={`${nonzeroWeeks}/26 non-zero weeks`}
          icon={ShieldCheck}
          tone={confidence === "High" ? "emerald" : confidence === "Moderate" ? "amber" : "rose"}
        />
      </div>

      {/* ============ Chart + Insights ============ */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 mt-4">
        {/* Forecast chart */}
        <Card className="xl:col-span-3 p-5">
          <div className="flex items-center justify-between gap-3 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">AI Sales Forecast</h2>
              <p className="text-[11px] text-ink-500">
                Weekly revenue, actual vs projected · best model: <span className="font-bold">{forecast.model}</span>
                {Number.isFinite(forecast.modelMae) && forecast.modelMae > 0 && (
                  <> · backtest MAE {formatCurrency(forecast.modelMae)}</>
                )}
              </p>
            </div>
            <CsvButton filename={`ai-forecast-${new Date().toISOString().slice(0, 10)}.csv`} rows={forecastCsv} />
          </div>
          <ForecastChart
            actual={weekBuckets.map((w) => ({ label: w.label, value: Math.round(w.value) }))}
            forecast={forecast.points}
          />
          {forecast.lowConfidence && (
            <p className="mt-2 flex items-start gap-2 text-[11px] text-pastel-amber-ink bg-pastel-amber/60 border border-pastel-amber rounded-xl px-3 py-2">
              <Info size={14} className="mt-0.5 shrink-0" />
              Limited history ({nonzeroWeeks} active week{nonzeroWeeks === 1 ? "" : "s"}). The model will sharpen
              automatically as more orders land — treat the projection as directional until then.
            </p>
          )}
          {/* week-by-week projection */}
          <TableWrap>
            <thead>
              <tr>
                <Th>Week</Th>
                <Th>Projected</Th>
                <Th className="text-right">80% band</Th>
              </tr>
            </thead>
            <tbody>
              {forecast.points.slice(0, 6).map((p, i) => (
                <tr key={i} className="hover:bg-canvas/60">
                  <Td className="font-semibold">{p.label}</Td>
                  <Td>{formatCurrency(p.value)}</Td>
                  <Td className="text-right text-ink-500 text-xs">
                    {formatCurrency(p.lower)} – {formatCurrency(p.upper)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        {/* Insights feed */}
        <Card className="xl:col-span-2 p-5">
          <h2 className="font-bold text-ink-900">What the data is telling you</h2>
          <p className="text-[11px] text-ink-500 pb-3">Rule-driven reads from the last 90 days + live register state.</p>
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {insights.length === 0 && (
              <p className="text-sm text-ink-500 py-10 text-center">
                No notable signals yet — insights appear as orders and attendance accumulate.
              </p>
            )}
            {insights.map((ins, i) => (
              <div key={i} className="flex items-start gap-3 rounded-2xl border border-line bg-canvas/50 p-3.5">
                <InsightIcon tone={ins.tone} />
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-ink-900 leading-snug">{ins.title}</p>
                  <p className="mt-1 text-[11px] leading-snug text-ink-500">{ins.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ============ Smart restock + Ask AI ============ */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 mt-4">
        {/* Smart restock */}
        <Card className="xl:col-span-3">
          <div className="flex items-center justify-between gap-3 p-5 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">AI Smart Restock</h2>
              <p className="text-[11px] text-ink-500">30-day projected demand per SKU · suggests reorder qty with 25% safety stock</p>
            </div>
            <CsvButton
              filename={`ai-smart-restock-${new Date().toISOString().slice(0, 10)}.csv`}
              rows={restock.map((r) => ({
                SKU: r.sku,
                Product: r.name,
                "Stock on hand": r.stock,
                "Weekly demand": Number(r.weeklyAvg.toFixed(1)),
                "Projected 30d units": Math.ceil(r.projected30),
                "Days of cover": Number.isFinite(r.daysCover) ? Math.floor(r.daysCover) : "∞",
                "Suggested reorder": r.suggested,
              }))}
            />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Stock</Th>
                <Th>30d demand</Th>
                <Th>Cover</Th>
                <Th className="text-right">Reorder</Th>
              </tr>
            </thead>
            <tbody>
              {restock.map((r) => {
                const cover = r.daysCover;
                const tone = !Number.isFinite(cover) ? "slate" : cover < 21 ? "rose" : cover < 45 ? "amber" : "emerald";
                const label = r.suggested > 0 ? "Restock" : "Healthy";
                return (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <Td>
                      <span className="block font-semibold text-ink-900 leading-tight">{r.name}</span>
                      <span className="block text-[10px] text-ink-400 font-mono">{r.sku}</span>
                    </Td>
                    <Td>{formatNumber(r.stock)} {r.unit}</Td>
                    <Td>{formatNumber(Math.ceil(r.projected30))} {r.unit}/mo</Td>
                    <Td>
                      <Badge tone={tone as "rose" | "amber" | "emerald" | "slate"}>
                        {Number.isFinite(cover) ? `${Math.floor(cover)}d` : "∞"}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      {r.suggested > 0 ? (
                        <span className="font-extrabold text-pastel-red-ink">+{formatNumber(r.suggested)} {r.unit}</span>
                      ) : (
                        <span className="text-[11px] font-bold text-pastel-green-ink">{label}</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
              {restock.length === 0 && (
                <tr>
                  <Td colSpan={5} className="text-center text-ink-500 py-8">
                    No demand signal yet — restock suggestions appear once orders carry line items.
                  </Td>
                </tr>
              )}
            </tbody>
          </TableWrap>
        </Card>

        {/* Ask your ERP */}
        <Card className="xl:col-span-2 p-5 flex flex-col">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brand-black flex items-center justify-center">
              <Sparkles size={17} className="text-pastel-green" />
            </span>
            <div>
              <h2 className="font-bold text-ink-900 leading-tight">Ask your ERP</h2>
              <p className="text-[10px] text-ink-500">Instant answers from live data — no dashboard digging</p>
            </div>
          </div>
          <div className="mt-4 flex-1">
            <AskAiBox />
          </div>
        </Card>
      </div>

      {/* ============ How it works ============ */}
      <Card className="mt-4 p-5">
        <div className="flex items-start gap-3">
          <Info size={16} className="mt-0.5 shrink-0 text-ink-400" />
          <div className="text-[11px] leading-relaxed text-ink-500">
            <p className="font-bold text-ink-900 text-[12px]">How the AI works</p>
            <p className="mt-1">
              Three models compete every refresh: <b>WMA4</b> (recent weeks weighted 4·3·2·1), <b>TREND</b> (least-squares
              linear fit) and <b>BLEND</b> (their 50/50 average). The one with the lowest one-step-ahead backtest MAE on
              your own history wins — this query: <b>{forecast.model}</b> ({modelDescription}). The shaded band is ±1.28σ
              of residual error, a ~80% confidence interval. Smart restock uses the mean of the last 4 weeks per SKU with
              a 25% safety margin. Everything runs in your app against live Postgres — no data leaves the premises, and
              there is nothing to configure.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
