import { db } from "@/lib/db";
import { formatCurrency, formatNumber, formatDate } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  TableWrap,
  Th,
  Td,
  Badge,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TABS = [
  { key: "sales", label: "Sales" },
  { key: "products", label: "Products" },
  { key: "inventory", label: "Inventory" },
  { key: "customers", label: "Customers" },
  { key: "team", label: "Team & Attendance" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function toDateInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function localMidnight(value: string) {
  return new Date(`${value}T00:00:00`);
}
function localEnd(value: string) {
  const d = localMidnight(value);
  d.setDate(d.getDate() + 1);
  return d;
}

function Section({
  title,
  hint,
  filename,
  rows,
  children,
}: {
  title: string;
  hint?: string;
  filename: string;
  rows: Record<string, string | number>[];
  children: React.ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="font-bold text-ink-900">{title}</h2>
          {hint && <p className="text-xs text-ink-500">{hint}</p>}
        </div>
        <CsvButton filename={filename} rows={rows} />
      </div>
      <TableWrap>{children}</TableWrap>
    </Card>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; tab?: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "reports")) redirect("/dashboard"); }

  const { from: rawFrom, to: rawTo, tab: rawTab } = await searchParams;
  const today = new Date();
  const defFrom = new Date(today);
  defFrom.setDate(defFrom.getDate() - 90);
  const from = DATE_RE.test(rawFrom || "") ? rawFrom! : toDateInput(defFrom);
  const to = DATE_RE.test(rawTo || "") ? rawTo! : toDateInput(today);
  const tab: TabKey = (TABS.find((t) => t.key === rawTab)?.key || "sales") as TabKey;

  const fromD = localMidnight(from);
  const toD = localEnd(to);

  const [orders, products, customers, expenses, newCustomers, attendanceRows, employees] = await Promise.all([
    db.order.findMany({
      where: { date: { gte: fromD, lt: toD }, status: { not: "Cancelled" } },
      include: {
        customer: { select: { id: true, name: true, shopName: true } },
        salesman: { select: { id: true, name: true, monthlyTarget: true } },
        items: { include: { product: { select: { id: true, name: true, category: { select: { name: true } } } } } },
      },
      orderBy: { date: "asc" },
    }),
    db.product.findMany({ include: { category: true } }),
    db.customer.findMany({
      include: {
        orders: {
          where: { date: { gte: fromD, lt: toD }, status: { not: "Cancelled" } },
          select: { total: true },
        },
      },
    }),
    db.expense.findMany({ where: { date: { gte: fromD, lt: toD } } }),
    db.customer.count({ where: { createdAt: { gte: fromD, lt: toD } } }),
    db.attendance.findMany({ where: { date: { gte: fromD, lt: toD } } }),
    db.employee.findMany({
      where: { active: true },
      select: { id: true, name: true, role: true, monthlyTarget: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const revenue = orders.reduce((s, o) => s + o.total, 0);
  const orderCount = orders.length;
  const avgOrder = orderCount > 0 ? revenue / orderCount : 0;
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const net = revenue - expenseTotal;

  const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const monthName = (key: string) =>
    new Date(`${key}-01T00:00:00`).toLocaleString("en-IN", { month: "short", year: "numeric" });

  // Monthly series spanning the range
  const months: { key: string; label: string; revenue: number; orders: number }[] = [];
  {
    const d = new Date(fromD.getFullYear(), fromD.getMonth(), 1);
    const end = new Date(toD.getFullYear(), toD.getMonth(), 1);
    while (d <= end) {
      months.push({ key: monthKey(d), label: monthName(monthKey(d)), revenue: 0, orders: 0 });
      d.setMonth(d.getMonth() + 1);
    }
  }
  for (const o of orders) {
    const m = months.find((x) => x.key === monthKey(o.date));
    if (m) {
      m.revenue += o.total;
      m.orders += 1;
    }
  }

  // Orders by status (all statuses incl. cancelled for the range) — count from full set fetched? we filtered not Cancelled; fetch counts separately
  const statusCounts = new Map<string, number>();
  for (const o of orders) statusCounts.set(o.status, (statusCounts.get(o.status) || 0) + 1);

  // Sales by salesman
  const salesmanMap = new Map<string, { name: string; orders: number; revenue: number; target: number }>();
  for (const o of orders) {
    if (!o.salesmanId || !o.salesman) continue;
    const cur = salesmanMap.get(o.salesmanId) || {
      name: o.salesman.name,
      orders: 0,
      revenue: 0,
      target: o.salesman.monthlyTarget || 0,
    };
    cur.orders += 1;
    cur.revenue += o.total;
    salesmanMap.set(o.salesmanId, cur);
  }
  const salesmanRows = Array.from(salesmanMap.values()).sort((a, b) => b.revenue - a.revenue);

  // Top products by revenue in range
  const prodMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const o of orders) {
    for (const it of o.items) {
      const cur = prodMap.get(it.productId) || { name: it.product.name, qty: 0, revenue: 0 };
      cur.qty += it.qty;
      cur.revenue += it.total;
      prodMap.set(it.productId, cur);
    }
  }
  const topProducts = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 10);

  // Low stock
  const lowStock = products
    .filter((p) => p.stock <= (p.reorderLevel || 0))
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 10);

  // Inventory valuation by category
  const valMap = new Map<string, { units: number; cost: number; sale: number }>();
  for (const p of products) {
    const cat = p.category?.name || "Uncategorized";
    const cur = valMap.get(cat) || { units: 0, cost: 0, sale: 0 };
    cur.units += p.stock;
    cur.cost += p.stock * p.costPrice;
    cur.sale += p.stock * p.salePrice;
    valMap.set(cat, cur);
  }
  const valuation = Array.from(valMap.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.cost - a.cost);
  const totalStockCost = valuation.reduce((s, v) => s + v.cost, 0);
  const totalStockSale = valuation.reduce((s, v) => s + v.sale, 0);

  // Top customers in range
  const leaderboard = customers
    .map((c) => ({
      id: c.id,
      name: c.shopName || c.name,
      orders: c.orders.length,
      spent: c.orders.reduce((s, o) => s + o.total, 0),
    }))
    .filter((c) => c.orders > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 10);
  const activeBuyers = leaderboard.length;

  // Attendance summary in range
  const attByEmployee = new Map<string, { p: number; a: number; h: number; l: number }>();
  for (const r of attendanceRows) {
    const cur = attByEmployee.get(r.employeeId) || { p: 0, a: 0, h: 0, l: 0 };
    if (r.status === "Present") cur.p += 1;
    else if (r.status === "Absent") cur.a += 1;
    else if (r.status === "Half Day") cur.h += 1;
    else if (r.status === "Leave") cur.l += 1;
    attByEmployee.set(r.employeeId, cur);
  }
  const attendanceSummary = employees.map((e) => {
    const r = attByEmployee.get(e.id) || { p: 0, a: 0, h: 0, l: 0 };
    const markedDays = r.p + r.a + r.h + r.l;
    const pct = markedDays > 0 ? Math.round(((r.p + r.h * 0.5) / markedDays) * 100) : null;
    return { ...e, ...r, markedDays, pct };
  });

  const qs = (overrides: Record<string, string>) => {
    const params = new URLSearchParams({ from, to, tab, ...overrides });
    return `/reports?${params.toString()}`;
  };

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        title="Reports"
        subtitle={`Performance for ${formatDate(fromD)} – ${formatDate(localMidnight(to))}`}
        action={
          <form action="/reports" method="get" className="flex flex-wrap items-center gap-2">
            <input type="date" name="from" defaultValue={from} aria-label="From date"
              className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-emerald" />
            <span className="text-ink-400 text-xs font-bold">to</span>
            <input type="date" name="to" defaultValue={to} aria-label="To date"
              className="rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-emerald" />
            <input type="hidden" name="tab" value={tab} />
            <button type="submit"
              className="rounded-xl bg-brand-black text-white text-sm font-bold px-4 py-2 hover:bg-brand-black/90">
              Apply
            </button>
          </form>
        }
      />

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-2 -mt-2 mb-4">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-ink-400">Quick range</span>
        {[
          { label: "Last 30 days", days: 30 },
          { label: "Last 90 days", days: 90 },
          { label: "Last 6 months", days: 182 },
          { label: "Last 12 months", days: 365 },
        ].map((p) => {
          const d = new Date();
          d.setDate(d.getDate() - p.days);
          return (
            <a key={p.label} href={qs({ from: toDateInput(d), to: toDateInput(new Date()) })}
              className="text-[11px] font-bold text-ink-600 bg-white border border-line rounded-full px-3 py-1.5 hover:border-brand-emerald hover:text-ink-900">
              {p.label}
            </a>
          );
        })}
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard label="Revenue" value={formatCurrency(revenue)} sub={`${orderCount} orders`} tone="emerald" />
        <StatCard label="Avg order" value={formatCurrency(avgOrder)} tone="blue" />
        <StatCard label="Expenses" value={formatCurrency(expenseTotal)} tone="amber" />
        <StatCard label="Net (Rev − Exp)" value={formatCurrency(net)} tone={net >= 0 ? "emerald" : "rose"} />
        <StatCard label="New customers" value={String(newCustomers)} tone="indigo" />
        <StatCard label="Active buyers" value={String(activeBuyers)} tone="blue" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mt-5 mb-4">
        {TABS.map((t) => (
          <a key={t.key} href={qs({ tab: t.key })}
            className={
              tab === t.key
                ? "rounded-full bg-brand-black text-white text-[12px] font-bold px-4 py-2 shadow-pill"
                : "rounded-full bg-white border border-line text-ink-600 text-[12px] font-bold px-4 py-2 hover:border-brand-emerald"
            }>
            {t.label}
          </a>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {tab === "sales" && (
          <>
            {/* Revenue by month */}
            <Section
              title="Revenue by month"
              hint="Non-cancelled orders, in range"
              filename={`revenue-by-month-${from}-to-${to}.csv`}
              rows={months.map((m) => ({ Month: m.label, Orders: m.orders, Revenue: Math.round(m.revenue) }))}
            >
              <thead>
                <tr><Th>Month</Th><Th>Orders</Th><Th className="text-right">Revenue</Th></tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.key} className="hover:bg-canvas/60">
                    <Td className="font-semibold">{m.label}</Td>
                    <Td>{formatNumber(m.orders)}</Td>
                    <Td className="text-right font-bold">{formatCurrency(m.revenue)}</Td>
                  </tr>
                ))}
                <tr className="bg-canvas/60 font-bold">
                  <Td>Total</Td>
                  <Td>{formatNumber(orderCount)}</Td>
                  <Td className="text-right">{formatCurrency(revenue)}</Td>
                </tr>
              </tbody>
            </Section>

            {/* Orders by status */}
            <Section
              title="Orders by status"
              hint="Count per status in range (excludes cancelled)"
              filename={`orders-by-status-${from}-to-${to}.csv`}
              rows={Array.from(statusCounts.entries()).map(([status, count]) => ({ Status: status, Count: count }))}
            >
              <thead>
                <tr><Th>Status</Th><Th className="text-right">Orders</Th></tr>
              </thead>
              <tbody>
                {Array.from(statusCounts.entries()).sort((a, b) => b[1] - a[1]).map(([status, count]) => (
                  <tr key={status} className="hover:bg-canvas/60">
                    <Td><Badge tone="indigo">{status}</Badge></Td>
                    <Td className="text-right font-bold">{formatNumber(count)}</Td>
                  </tr>
                ))}
                {statusCounts.size === 0 && (
                  <tr><Td colSpan={2} className="text-center text-ink-500 py-8">No orders in range.</Td></tr>
                )}
              </tbody>
            </Section>

            {/* Sales by salesman */}
            <Section
              title="Sales by salesman"
              hint="Revenue vs individual monthly target"
              filename={`sales-by-salesman-${from}-to-${to}.csv`}
              rows={salesmanRows.map((r) => ({ Salesman: r.name, Orders: r.orders, Revenue: Math.round(r.revenue), Target: r.target, '% of target': r.target > 0 ? Math.round((r.revenue / r.target) * 100) : '' }))}
            >
              <thead>
                <tr><Th>Salesman</Th><Th>Orders</Th><Th>Revenue</Th><Th className="text-right">% of target</Th></tr>
              </thead>
              <tbody>
                {salesmanRows.map((r) => {
                  const pct = r.target > 0 ? Math.round((r.revenue / r.target) * 100) : null;
                  return (
                    <tr key={r.name} className="hover:bg-canvas/60">
                      <Td className="font-semibold">{r.name}</Td>
                      <Td>{formatNumber(r.orders)}</Td>
                      <Td>{formatCurrency(r.revenue)}</Td>
                      <Td className="text-right">
                        {pct === null ? <span className="text-ink-400 text-xs">no target</span>
                          : <Badge tone={pct >= 100 ? "emerald" : pct >= 60 ? "amber" : "rose"}>{pct}%</Badge>}
                      </Td>
                    </tr>
                  );
                })}
                {salesmanRows.length === 0 && (
                  <tr><Td colSpan={4} className="text-center text-ink-500 py-8">No sales attributed to a salesman in range.</Td></tr>
                )}
              </tbody>
            </Section>
          </>
        )}

        {tab === "products" && (
          <>
            {/* Top products */}
            <Section
              title="Top products"
              hint="By revenue in the selected range"
              filename={`top-products-${from}-to-${to}.csv`}
              rows={topProducts.map((p, i) => ({ Rank: i + 1, Product: p.name, 'Qty sold': p.qty, Revenue: Math.round(p.revenue) }))}
            >
              <thead>
                <tr><Th>#</Th><Th>Product</Th><Th>Qty sold</Th><Th className="text-right">Revenue</Th></tr>
              </thead>
              <tbody>
                {topProducts.map((p, i) => (
                  <tr key={p.name} className="hover:bg-canvas/60">
                    <Td><Badge tone={i === 0 ? "emerald" : "slate"}>{String(i + 1)}</Badge></Td>
                    <Td className="font-semibold">{p.name}</Td>
                    <Td>{formatNumber(p.qty)}</Td>
                    <Td className="text-right font-bold">{formatCurrency(p.revenue)}</Td>
                  </tr>
                ))}
                {topProducts.length === 0 && (
                  <tr><Td colSpan={4} className="text-center text-ink-500 py-8">No sales data in range.</Td></tr>
                )}
              </tbody>
            </Section>

            {/* Low stock */}
            <Section
              title="Low stock"
              hint="Stock at or below reorder level"
              filename={`low-stock-${to}.csv`}
              rows={lowStock.map((p) => ({ SKU: p.sku, Product: p.name, Stock: p.stock, ReorderLevel: p.reorderLevel ?? 0, Unit: p.unit }))}
            >
              <thead>
                <tr><Th>SKU</Th><Th>Product</Th><Th>Stock</Th><Th>Reorder</Th></tr>
              </thead>
              <tbody>
                {lowStock.map((p) => (
                  <tr key={p.id} className="hover:bg-canvas/60">
                    <Td className="font-mono text-xs">{p.sku}</Td>
                    <Td className="font-semibold">{p.name}</Td>
                    <Td className="font-bold text-pastel-red-ink">{formatNumber(p.stock)} {p.unit}</Td>
                    <Td className="text-ink-500">{formatNumber(p.reorderLevel ?? 0)} {p.unit}</Td>
                  </tr>
                ))}
                {lowStock.length === 0 && (
                  <tr><Td colSpan={4} className="text-center text-ink-500 py-8">Everything is above reorder level.</Td></tr>
                )}
              </tbody>
            </Section>
          </>
        )}

        {tab === "inventory" && (
          <>
            {/* Valuation by category */}
            <Section
              title="Inventory valuation"
              hint={`At cost ${formatCurrency(totalStockCost)} · at sale ${formatCurrency(totalStockSale)}`}
              filename={`inventory-valuation-${to}.csv`}
              rows={valuation.map((v) => ({ Category: v.category, Units: v.units, 'Value at cost': Math.round(v.cost), 'Value at sale': Math.round(v.sale) }))}
            >
              <thead>
                <tr><Th>Category</Th><Th>Units</Th><Th>At cost</Th><Th className="text-right">At sale</Th></tr>
              </thead>
              <tbody>
                {valuation.map((v) => (
                  <tr key={v.category} className="hover:bg-canvas/60">
                    <Td className="font-semibold">{v.category}</Td>
                    <Td>{formatNumber(v.units)}</Td>
                    <Td>{formatCurrency(v.cost)}</Td>
                    <Td className="text-right font-bold">{formatCurrency(v.sale)}</Td>
                  </tr>
                ))}
                {valuation.length === 0 && (
                  <tr><Td colSpan={4} className="text-center text-ink-500 py-8">No products yet.</Td></tr>
                )}
              </tbody>
            </Section>

            {/* Valuation summary */}
            <Card className="p-6 flex flex-col justify-center">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Valuation summary</p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="text-sm text-ink-500">Stock value at cost</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatCurrency(totalStockCost)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="text-sm text-ink-500">Stock value at sale price</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatCurrency(totalStockSale)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="text-sm text-ink-500">Potential margin</span>
                  <span className="text-lg font-extrabold text-pastel-green-ink">{formatCurrency(totalStockSale - totalStockCost)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-ink-500">Products</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatNumber(products.length)}</span>
                </div>
              </div>
            </Card>
          </>
        )}

        {tab === "customers" && (
          <>
            {/* Top customers */}
            <Section
              title="Top customers"
              hint="By spend in the selected range"
              filename={`top-customers-${from}-to-${to}.csv`}
              rows={leaderboard.map((c, i) => ({ Rank: i + 1, Customer: c.name, Orders: c.orders, 'Total spent': Math.round(c.spent) }))}
            >
              <thead>
                <tr><Th>#</Th><Th>Customer</Th><Th>Orders</Th><Th className="text-right">Total spent</Th></tr>
              </thead>
              <tbody>
                {leaderboard.map((c, i) => (
                  <tr key={c.id} className="hover:bg-canvas/60">
                    <Td><Badge tone={i === 0 ? "emerald" : "slate"}>{String(i + 1)}</Badge></Td>
                    <Td className="font-semibold">{c.name}</Td>
                    <Td>{formatNumber(c.orders)}</Td>
                    <Td className="text-right font-bold">{formatCurrency(c.spent)}</Td>
                  </tr>
                ))}
                {leaderboard.length === 0 && (
                  <tr><Td colSpan={4} className="text-center text-ink-500 py-8">No customer orders in range.</Td></tr>
                )}
              </tbody>
            </Section>

            {/* Acquisition */}
            <Card className="p-6 flex flex-col justify-center">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-ink-400">Acquisition &amp; activity</p>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="text-sm text-ink-500">New customers in range</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatNumber(newCustomers)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <span className="text-sm text-ink-500">Active buyers in range</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatNumber(activeBuyers)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-ink-500">Total customers on file</span>
                  <span className="text-lg font-extrabold text-ink-900">{formatNumber(customers.length)}</span>
                </div>
              </div>
            </Card>
          </>
        )}

        {tab === "team" && (
          <>
            {/* Attendance summary */}
            <Section
              title="Attendance summary"
              hint="Present / absent / half / leave in the selected range"
              filename={`attendance-summary-${from}-to-${to}.csv`}
              rows={attendanceSummary.map((r) => ({ Member: r.name, Present: r.p, Absent: r.a, 'Half Day': r.h, Leave: r.l, 'Marked days': r.markedDays, 'Attendance %': r.pct ?? '' }))}
            >
              <thead>
                <tr><Th>Member</Th><Th>Present</Th><Th>Absent</Th><Th>Half</Th><Th>Leave</Th><Th>Marked</Th><Th className="text-right">Attendance %</Th></tr>
              </thead>
              <tbody>
                {attendanceSummary.map((r) => (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <Td>
                      <span className="font-semibold text-ink-900">{r.name}</span>
                      <span className="block text-[11px] text-ink-500">{r.role}</span>
                    </Td>
                    <Td>{formatNumber(r.p)}</Td>
                    <Td>{formatNumber(r.a)}</Td>
                    <Td>{formatNumber(r.h)}</Td>
                    <Td>{formatNumber(r.l)}</Td>
                    <Td className="font-semibold">{formatNumber(r.markedDays)}</Td>
                    <Td className="text-right">
                      {r.pct === null ? <span className="text-ink-400 text-xs">no records</span>
                        : <Badge tone={r.pct >= 90 ? "emerald" : r.pct >= 70 ? "amber" : "rose"}>{r.pct}%</Badge>}
                    </Td>
                  </tr>
                ))}
                {attendanceSummary.length === 0 && (
                  <tr><Td colSpan={7} className="text-center text-ink-500 py-8">No active team members yet.</Td></tr>
                )}
              </tbody>
            </Section>

            {/* Sales vs target */}
            <Section
              title="Sales vs target"
              hint="Revenue per member vs monthly target (range shown, target is monthly)"
              filename={`sales-vs-target-${from}-to-${to}.csv`}
              rows={salesmanRows.map((r) => ({ Member: r.name, Orders: r.orders, Revenue: Math.round(r.revenue), 'Monthly target': r.target, '% of target': r.target > 0 ? Math.round((r.revenue / r.target) * 100) : '' }))}
            >
              <thead>
                <tr><Th>Member</Th><Th>Orders</Th><Th>Revenue</Th><Th>Target</Th><Th className="text-right">% of target</Th></tr>
              </thead>
              <tbody>
                {salesmanRows.map((r) => {
                  const pct = r.target > 0 ? Math.round((r.revenue / r.target) * 100) : null;
                  return (
                    <tr key={r.name} className="hover:bg-canvas/60">
                      <Td className="font-semibold">{r.name}</Td>
                      <Td>{formatNumber(r.orders)}</Td>
                      <Td>{formatCurrency(r.revenue)}</Td>
                      <Td className="text-ink-500">{r.target > 0 ? formatCurrency(r.target) : "—"}</Td>
                      <Td className="text-right">
                        {pct === null ? <span className="text-ink-400 text-xs">no target</span>
                          : <Badge tone={pct >= 100 ? "emerald" : pct >= 60 ? "amber" : "rose"}>{pct}%</Badge>}
                      </Td>
                    </tr>
                  );
                })}
                {salesmanRows.length === 0 && (
                  <tr><Td colSpan={5} className="text-center text-ink-500 py-8">No sales attributed to a member in range.</Td></tr>
                )}
              </tbody>
            </Section>
          </>
        )}
      </div>

      <p className="mt-6 text-center text-[11px] text-ink-400">
        Range {formatDate(fromD)} – {formatDate(localMidnight(to))} · all figures exclude cancelled orders · exports are CSV.
      </p>
    </div>
  );
}
