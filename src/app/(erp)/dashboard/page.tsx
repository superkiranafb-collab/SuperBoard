import Link from "next/link";
import {
  TrendingUp,
  ClipboardList,
  Users,
  Banknote,
  BarChart3,
  Activity,
  ShoppingCart,
  ArrowUpRight,
  Package,
  ArrowRight,
  Plus,
} from "lucide-react";
import { db } from "@/lib/db";
import {
  formatCurrency,
  formatCompactINR,
  formatCompactNumber,
  formatOrderDate,
  formatNumber,
  initials,
} from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  DeltaPill,
  CardHeader,
} from "@/components/ui";
import { BarsChart, GoalGauge } from "@/components/Charts";
import SmartBanner from "@/components/SmartBanner";
import AiInsightsCard from "@/components/AiInsightsCard";
import LiveOrderFeed from "@/components/LiveOrderFeed";
import LiveSalesWorldMap from "@/components/LiveSalesWorldMap";

export const dynamic = "force-dynamic";

type Range = "month" | "quarter" | "year";

function pctChange(cur: number, prev: number) {
  if (prev === 0) return cur > 0 ? 100 : 0;
  return ((cur - prev) / prev) * 100;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range: rawRange } = await searchParams;
  const range: Range = rawRange === "quarter" || rawRange === "year" ? rawRange : "month";

  const now = new Date();
  const startOfMonth = (offset: number) =>
    new Date(now.getFullYear(), now.getMonth() - offset, 1);

  const [ordersRaw, products, invoices, targetSetting] = await Promise.all([
    db.order.findMany({
      where: { status: { not: "Cancelled" } },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
      orderBy: { date: "desc" },
    }),
    db.product.findMany({ include: { category: true } }),
    db.invoice.findMany(),
    db.setting.findUnique({ where: { key: "monthly_sales_target" } }),
  ]);

  const monthlyTarget = Math.max(1, Number(targetSetting?.value) || 1_000_000);

  const monthSum = (offset: number) => {
    const from = startOfMonth(offset);
    const to = startOfMonth(offset - 1);
    return ordersRaw
      .filter((o) => o.date >= from && o.date < to)
      .reduce((s, o) => s + o.total, 0);
  };
  const monthCount = (offset: number) => {
    const from = startOfMonth(offset);
    const to = startOfMonth(offset - 1);
    return ordersRaw.filter((o) => o.date >= from && o.date < to).length;
  };
  const monthClients = (offset: number) => {
    const from = startOfMonth(offset);
    const to = startOfMonth(offset - 1);
    return new Set(
      ordersRaw.filter((o) => o.date >= from && o.date < to).map((o) => o.customerId)
    ).size;
  };
  const monthAvg = (offset: number) => {
    const count = monthCount(offset);
    return count === 0 ? 0 : monthSum(offset) / count;
  };
  const monthInvoiced = (offset: number) => {
    const from = startOfMonth(offset);
    const to = startOfMonth(offset - 1);
    return invoices
      .filter((i) => i.createdAt >= from && i.createdAt < to)
      .reduce((s, i) => s + i.amount, 0);
  };

  const revenueThis = monthSum(0);
  const revenuePrev = monthSum(1);
  const ordersThis = monthCount(0);
  const ordersPrev = monthCount(1);
  const clientsThis = monthClients(0);
  const clientsPrev = monthClients(1);
  const aovThis = monthAvg(0);
  const aovPrev = monthAvg(1);
  const invoicedThis = monthInvoiced(0);
  const invoicedPrev = monthInvoiced(1);

  const revDelta = pctChange(revenueThis, revenuePrev);
  const ordersDelta = pctChange(ordersThis, ordersPrev);
  const clientsDelta = pctChange(clientsThis, clientsPrev);
  const aovDelta = pctChange(aovThis, aovPrev);
  const invoicedDelta = pctChange(invoicedThis, invoicedPrev);

  const deltaOf = (pct: number) => ({
    value: `${Math.abs(pct).toFixed(1)}%`,
    trend: (Math.abs(pct) < 0.05 ? "flat" : pct >= 0 ? "up" : "down") as "up" | "down" | "flat",
  });

  /* ------------------------------ Range series ----------------------------- */
  let bars: { label: string; value: number }[] = [];
  let headline = 0;
  let headlinePrev = 0;
  let headlineLabel = "";
  if (range === "month") {
    for (let i = 6; i >= 0; i--) {
      const d = startOfMonth(i);
      bars.push({
        label: d.toLocaleString("en-IN", { month: "short" }),
        value: monthSum(i),
      });
    }
    headline = revenueThis;
    headlinePrev = revenuePrev;
    headlineLabel = "vs last month";
  } else if (range === "quarter") {
    for (let q = 3; q >= 0; q--) {
      const currentQuarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
      const qStart = new Date(now.getFullYear(), currentQuarterStartMonth - q * 3, 1);
      const qEnd = new Date(now.getFullYear(), currentQuarterStartMonth - q * 3 + 3, 1);
      const value = ordersRaw
        .filter((o) => o.date >= qStart && o.date < qEnd)
        .reduce((s, o) => s + o.total, 0);
      const qNum = Math.floor(qStart.getMonth() / 3) + 1;
      bars.push({
        label: `Q${qNum} ’${String(qStart.getFullYear()).slice(2)}`,
        value,
      });
    }
    headline = bars[3]?.value ?? 0;
    headlinePrev = bars[2]?.value ?? 0;
    headlineLabel = "vs last quarter";
  } else {
    for (let y = 2; y >= 0; y--) {
      const year = now.getFullYear() - y;
      const yStart = new Date(year, 0, 1);
      const yEnd = new Date(year + 1, 0, 1);
      const value = ordersRaw
        .filter((o) => o.date >= yStart && o.date < yEnd)
        .reduce((s, o) => s + o.total, 0);
      bars.push({ label: String(year), value });
    }
    headline = bars[2]?.value ?? 0;
    headlinePrev = bars[1]?.value ?? 0;
    headlineLabel = "vs last year";
  }
  const headlineDiff = headline - headlinePrev;

  /* --------------------------- Performance gauge --------------------------- */
  const collectedThisMonth = invoices
    .filter(
      (i) =>
        i.createdAt >= startOfMonth(0) && i.createdAt < startOfMonth(-1)
    )
    .reduce((s, i) => s + i.paidAmount, 0);
  const goalPercent = Math.min(100, (revenueThis / monthlyTarget) * 100);

  /* ------------------------------ Products KPI ----------------------------- */
  // qty sold this/last month per product
  const qtyThis = new Map<string, number>();
  const qtyPrev = new Map<string, number>();
  const m0 = startOfMonth(0);
  const m1 = startOfMonth(1);
  const m2 = startOfMonth(2);
  for (const o of ordersRaw) {
    for (const it of o.items) {
      if (o.date >= m0) qtyThis.set(it.productId, (qtyThis.get(it.productId) ?? 0) + it.qty);
      else if (o.date >= m1 && o.date < m0)
        qtyPrev.set(it.productId, (qtyPrev.get(it.productId) ?? 0) + it.qty);
    }
  }
  const topProducts = products
    .map((p) => ({
      product: p,
      qty: oItemsQty(ordersRaw, p.id),
      growth: pctChange(qtyThis.get(p.id) ?? 0, qtyPrev.get(p.id) ?? 0),
    }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 2);

  function oItemsQty(orders: typeof ordersRaw, productId: string) {
    let q = 0;
    for (const o of orders)
      for (const it of o.items) if (it.productId === productId) q += it.qty;
    return q;
  }

  /* ------------------------------- Low stock ------------------------------- */
  const lowStock = products.filter((p) => p.stock <= p.reorderLevel);

  // Week-over-week customer activity for the smart banner
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const twoWeeksAgo = new Date(now.getTime() - 14 * 86400000);
  const activeThisWeek = new Set(
    ordersRaw.filter((o) => o.date >= weekAgo).map((o) => o.customerId)
  ).size;
  const activeLastWeek = new Set(
    ordersRaw.filter((o) => o.date >= twoWeeksAgo && o.date < weekAgo).map((o) => o.customerId)
  ).size;

  let banner: { message: string; tone: "growth" | "warning" };
  if (lowStock.length > 0) {
    banner = {
      message: `${lowStock.length} product${lowStock.length > 1 ? "s" : ""} at or below reorder level — tap to restock`,
      tone: "warning",
    };
  } else if (activeThisWeek > activeLastWeek) {
    banner = { message: "Daily customer count increased!", tone: "growth" };
  } else {
    banner = {
      message: `${Math.round(goalPercent)}% of this month’s sales target reached`,
      tone: "growth",
    };
  }

  const recentOrders = ordersRaw.slice(0, 4);

  const rangeTabs: { key: Range; label: string }[] = [
    { key: "month", label: "Month" },
    { key: "quarter", label: "Quarter" },
    { key: "year", label: "Year" },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="SuperGate Workspace"
        title="Dashboard"
        subtitle="A clear view of your business, today."
        action={
          <Link
            href="/sales/new"
            className="inline-flex items-center gap-2 bg-brand-black hover:bg-ink-800 text-white text-sm font-semibold rounded-xl px-4 h-11 transition shadow-pill"
          >
            <Plus size={16} /> New sale
          </Link>
        }
      />

      {/* ------------------------------- KPI row ------------------------------ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <StatCard
          label="Total Revenue"
          value={formatCompactINR(revenueThis)}
          icon={TrendingUp}
          tone="green"
          delta={deltaOf(revDelta)}
        />
        <StatCard
          label="Total Orders"
          value={formatNumber(ordersThis)}
          icon={ClipboardList}
          tone="blue"
          delta={deltaOf(ordersDelta)}
        />
        <StatCard
          label="Active Clients"
          value={formatNumber(clientsThis)}
          icon={Users}
          tone="indigo"
          delta={deltaOf(clientsDelta)}
        />
        <StatCard
          label="Avg. Order Value"
          value={formatCurrency(aovThis)}
          icon={Banknote}
          tone="amber"
          delta={deltaOf(aovDelta)}
        />
      </div>

      <LiveSalesWorldMap />

      {/* --------------------- Chart + performance row ----------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 mb-5">
        <Card className="erp-accent-card xl:col-span-3 pb-5">
          <CardHeader
            icon={BarChart3}
            title="Total Sales Overview"
            subtitle="Revenue performance over time"
            right={
              <div className="flex items-center rounded-xl border border-line bg-canvas p-1">
                {rangeTabs.map((t) => (
                  <Link
                    key={t.key}
                    href={`/dashboard?range=${t.key}`}
                    scroll={false}
                    className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition ${
                      range === t.key
                        ? "bg-white text-ink-900 shadow-card"
                        : "text-ink-500 hover:text-ink-800"
                    }`}
                  >
                    {t.label}
                  </Link>
                ))}
              </div>
            }
          />
          <div className="px-5 pt-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <p className="text-[30px] leading-8 font-extrabold tracking-tight text-ink-900">
                {formatCurrency(headline)}
              </p>
              <p
                className={`flex items-center gap-1 text-[12px] font-bold ${
                  headlineDiff >= 0 ? "text-pastel-green-ink" : "text-pastel-red-ink"
                }`}
              >
                {headlineDiff >= 0 ? "↑" : "↓"} {formatCurrency(Math.abs(headlineDiff))}
                <span className="text-ink-400 font-semibold">{headlineLabel}</span>
              </p>
            </div>
          </div>
          <div className="px-3 pt-2">
            <BarsChart data={bars} />
          </div>
        </Card>

        <Card className="xl:col-span-2 p-5 flex flex-col">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-canvas flex items-center justify-center text-ink-500">
                <Activity size={18} strokeWidth={1.9} />
              </span>
              <h2 className="text-[15px] font-extrabold text-ink-900">Sales Performance</h2>
            </div>
            <Link
              href="/reports"
              aria-label="Open reports"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:bg-canvas hover:text-ink-900 transition"
            >
              <ArrowUpRight size={17} />
            </Link>
          </div>

          <div className="flex flex-col items-center pt-4">
            <GoalGauge percent={goalPercent} />
            <p className="text-[10px] text-ink-400 font-semibold -mt-1">
              Target {formatCompactINR(monthlyTarget)} this month
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-canvas mt-4">
            <div>
              <p className="text-[11px] font-semibold text-ink-500">Sales</p>
              <p className="text-lg font-extrabold text-ink-900 leading-6 mt-0.5 flex items-center gap-2">
                {formatNumber(ordersThis)}
                <DeltaPill {...deltaOf(ordersDelta)} />
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-ink-500">Invoiced</p>
              <p className="text-lg font-extrabold text-ink-900 leading-6 mt-0.5 flex items-center gap-2 justify-end">
                {formatCompactINR(invoicedThis)}
                <DeltaPill {...deltaOf(invoicedDelta)} />
              </p>
            </div>
          </div>

          <div className="mt-auto">
            <SmartBanner message={banner.message} tone={banner.tone} />
          </div>
        </Card>
      </div>

      {/* ------------------- AI insight + live order feed ------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 mb-5">
        <AiInsightsCard className="xl:col-span-3" />
        <LiveOrderFeed className="xl:col-span-2" />
      </div>

      {/* ------------------- Recent orders + top products ------------------- */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <Card className="xl:col-span-3">
          <CardHeader
            icon={ShoppingCart}
            title="Recent Orders"
            subtitle="Latest customer activity"
            right={
              <Link
                href="/sales"
                className="flex items-center gap-1 text-[12px] font-extrabold text-ink-800 hover:text-ink-900 hover:underline"
              >
                View all <ArrowUpRight size={13} strokeWidth={2.5} />
              </Link>
            }
          />
          <ul className="px-3 pb-4 pt-2">
            {recentOrders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/sales/${o.id}`}
                  className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-canvas/60 transition"
                >
                  <span className="w-10 h-10 rounded-full bg-pastel-lavender text-pastel-indigo-ink text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    {initials(o.customer.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-extrabold text-ink-900 truncate">
                      {o.customer.name}
                    </span>
                    <span className="block text-[11px] text-ink-500 truncate">
                      {o.number} · {formatOrderDate(o.date)}
                    </span>
                  </span>
                  <span className="ml-auto text-right shrink-0">
                    <span className="block text-[13px] font-extrabold text-ink-900">
                      {formatCurrency(o.total)}
                    </span>
                    <span className="mt-0.5 inline-block">
                      <StatusBadge status={o.status} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
            {recentOrders.length === 0 && (
              <li className="text-sm text-ink-500 text-center py-10">
                No orders yet. Create your first sale.
              </li>
            )}
          </ul>
        </Card>

        <Card className="erp-accent-card xl:col-span-2 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-canvas flex items-center justify-center text-ink-500">
                <Package size={18} strokeWidth={1.9} />
              </span>
              <h2 className="text-[15px] font-extrabold text-ink-900">Top Products</h2>
            </div>
            <Link
              href="/reports"
              aria-label="Open reports"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-ink-400 hover:bg-canvas hover:text-ink-900 transition"
            >
              <ArrowUpRight size={17} />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-4">
            {topProducts.map(({ product, qty, growth }, i) => {
              const dark = i === 0;
              return (
                <Link
                  key={product.id}
                  href={`/inventory/${product.id}/edit`}
                  className={`rounded-2xl p-4 min-h-36 flex flex-col transition hover:-translate-y-0.5 ${
                    dark ? "bg-brand-black text-white" : "bg-pastel-green text-ink-900"
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      dark ? "bg-white/10 text-pastel-green" : "bg-white text-pastel-green-ink"
                    }`}
                  >
                    <Package size={17} strokeWidth={1.9} />
                  </span>
                  <span className="mt-auto">
                    <span className="block text-[13px] font-extrabold leading-snug">
                      {product.name}
                    </span>
                    <span
                      className={`block text-[10.5px] font-semibold mt-1.5 ${
                        dark ? "text-white/60" : "text-ink-500"
                      }`}
                    >
                      {formatCompactNumber(qty)} sales ·{" "}
                      <span className={growth >= 0 ? (dark ? "text-pastel-green" : "text-pastel-green-ink") : (dark ? "text-[#FDA29B]" : "text-pastel-red-ink")}>
                        {growth >= 0 ? "+" : ""}
                        {Math.round(growth)}%
                      </span>
                    </span>
                  </span>
                </Link>
              );
            })}
            {topProducts.length === 0 && (
              <p className="col-span-2 text-sm text-ink-500 text-center py-8">
                No sales yet. Top products will appear here.
              </p>
            )}
          </div>

          <Link
            href="/inventory"
            className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-line h-10 text-[12px] font-bold text-ink-600 hover:bg-canvas hover:text-ink-900 transition"
          >
            Manage all products <ArrowRight size={13} />
          </Link>
        </Card>
      </div>
    </div>
  );
}
