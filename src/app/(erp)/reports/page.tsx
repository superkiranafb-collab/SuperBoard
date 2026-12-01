import { db } from "@/lib/db";
import { formatCurrency, formatNumber } from "@/lib/utils";
import {
  PageHeader,
  Card,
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

export default async function ReportsPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "reports")) redirect("/dashboard"); }
  const [orders, products, customers] = await Promise.all([
    db.order.findMany({
      where: { status: { not: "Cancelled" } },
      include: {
        customer: true,
        items: { include: { product: true } },
      },
      orderBy: { date: "desc" },
    }),
    db.product.findMany({ include: { category: true } }),
    db.customer.findMany({ include: { orders: { where: { status: { not: "Cancelled" } } } } }),
  ]);

  // Monthly sales (last 6 months)
  const months: { label: string; key: string; revenue: number; orders: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      label: d.toLocaleString("en-IN", { month: "long", year: "numeric" }),
      key: `${d.getFullYear()}-${d.getMonth()}`,
      revenue: 0,
      orders: 0,
    });
  }
  for (const o of orders) {
    const key = `${o.date.getFullYear()}-${o.date.getMonth()}`;
    const m = months.find((x) => x.key === key);
    if (m) {
      m.revenue += o.total;
      m.orders += 1;
    }
  }

  // Top products by qty sold
  const prodMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const o of orders) {
    for (const it of o.items) {
      const cur = prodMap.get(it.productId) || { name: it.product.name, qty: 0, revenue: 0 };
      cur.qty += it.qty;
      cur.revenue += it.total;
      prodMap.set(it.productId, cur);
    }
  }
  const topProducts = Array.from(prodMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  // Inventory valuation by category
  const valMap = new Map<string, { units: number; value: number }>();
  for (const p of products) {
    const cat = p.category?.name || "Uncategorized";
    const cur = valMap.get(cat) || { units: 0, value: 0 };
    cur.units += p.stock;
    cur.value += p.stock * p.costPrice;
    valMap.set(cat, cur);
  }
  const valuation = Array.from(valMap.entries()).map(([category, v]) => ({
    category,
    ...v,
  }));

  // Customer leaderboard
  const leaderboard = customers
    .map((c) => ({
      name: c.name,
      orders: c.orders.length,
      spent: c.orders.reduce((s, o) => s + o.total, 0),
    }))
    .filter((c) => c.orders > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 8);

  return (
    <div>
      <PageHeader
        eyebrow="Insights"
        title="Reports"
        subtitle="Sales performance, inventory valuation and customer insights"
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Monthly sales */}
        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">Monthly sales</h2>
              <p className="text-xs text-ink-500">Last 6 months</p>
            </div>
            <CsvButton
              filename="monthly-sales.csv"
              rows={months.map((m) => ({
                Month: m.label,
                Orders: m.orders,
                Revenue: Math.round(m.revenue),
              }))}
            />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Month</Th>
                <Th>Orders</Th>
                <Th className="text-right">Revenue</Th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.key} className="hover:bg-canvas/60">
                  <Td className="font-semibold">{m.label}</Td>
                  <Td>{m.orders}</Td>
                  <Td className="text-right font-bold">{formatCurrency(m.revenue)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        {/* Top products */}
        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">Top products</h2>
              <p className="text-xs text-ink-500">By revenue</p>
            </div>
            <CsvButton
              filename="top-products.csv"
              rows={topProducts.map((p) => ({
                Product: p.name,
                "Qty sold": p.qty,
                Revenue: Math.round(p.revenue),
              }))}
            />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>Product</Th>
                <Th>Qty sold</Th>
                <Th className="text-right">Revenue</Th>
              </tr>
            </thead>
            <tbody>
              {topProducts.map((p, i) => (
                <tr key={p.name} className="hover:bg-canvas/60">
                  <Td>
                    <Badge tone={i === 0 ? "emerald" : "slate"}>{String(i + 1)}</Badge>
                  </Td>
                  <Td className="font-semibold">{p.name}</Td>
                  <Td>{formatNumber(p.qty)}</Td>
                  <Td className="text-right font-bold">{formatCurrency(p.revenue)}</Td>
                </tr>
              ))}
              {topProducts.length === 0 && (
                <tr>
                  <Td colSpan={4} className="text-center text-ink-500 py-8">
                    No sales data yet.
                  </Td>
                </tr>
              )}
            </tbody>
          </TableWrap>
        </Card>

        {/* Inventory valuation */}
        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">Inventory valuation</h2>
              <p className="text-xs text-ink-500">Stock value at cost, by category</p>
            </div>
            <CsvButton
              filename="inventory-valuation.csv"
              rows={valuation.map((v) => ({
                Category: v.category,
                Units: v.units,
                Value: Math.round(v.value),
              }))}
            />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th>Units</Th>
                <Th className="text-right">Value (at cost)</Th>
              </tr>
            </thead>
            <tbody>
              {valuation.map((v) => (
                <tr key={v.category} className="hover:bg-canvas/60">
                  <Td className="font-semibold">{v.category}</Td>
                  <Td>{formatNumber(v.units)}</Td>
                  <Td className="text-right font-bold">{formatCurrency(v.value)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>

        {/* Customer leaderboard */}
        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <div>
              <h2 className="font-bold text-ink-900">Top customers</h2>
              <p className="text-xs text-ink-500">By lifetime spend</p>
            </div>
            <CsvButton
              filename="top-customers.csv"
              rows={leaderboard.map((c) => ({
                Customer: c.name,
                Orders: c.orders,
                "Total spent": Math.round(c.spent),
              }))}
            />
          </div>
          <TableWrap>
            <thead>
              <tr>
                <Th>#</Th>
                <Th>Customer</Th>
                <Th>Orders</Th>
                <Th className="text-right">Total spent</Th>
              </tr>
            </thead>
            <tbody>
              {leaderboard.map((c, i) => (
                <tr key={c.name} className="hover:bg-canvas/60">
                  <Td>
                    <Badge tone={i === 0 ? "emerald" : "slate"}>{String(i + 1)}</Badge>
                  </Td>
                  <Td className="font-semibold">{c.name}</Td>
                  <Td>{c.orders}</Td>
                  <Td className="text-right font-bold">{formatCurrency(c.spent)}</Td>
                </tr>
              ))}
              {leaderboard.length === 0 && (
                <tr>
                  <Td colSpan={4} className="text-center text-ink-500 py-8">
                    No customer data yet.
                  </Td>
                </tr>
              )}
            </tbody>
          </TableWrap>
        </Card>
      </div>
    </div>
  );
}
