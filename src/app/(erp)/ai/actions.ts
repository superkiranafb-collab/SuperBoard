"use server";

import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { canAccess } from "@/lib/permissions";
import { weeklySeries, buildForecast } from "@/lib/forecast";
import { formatCurrency, formatNumber } from "@/lib/utils";

async function guardAi() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!canAccess(session.role, "ai")) throw new Error("You do not have permission to use AI Insights.");
  return session;
}

/**
 * "Ask your ERP" — natural-language Q&A over live data.
 * Deterministic intent matching, answered from Postgres in milliseconds.
 * (External LLM gateway is not available on this plan — this runs fully in-app.)
 */
export async function askAi(question: string): Promise<string> {
  await guardAi();
  const q = question.toLowerCase().trim();
  if (!q) return "Ask me something about your business — try one of the suggestion chips.";

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d90 = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  const d26w = new Date(now.getTime() - 27 * 7 * 24 * 60 * 60 * 1000);

  try {
    /* ------- FORECAST ------- */
    if (/(forecast|predict|projection|next (30|month|quarter)|what do you expect)/.test(q)) {
      const orders = await db.order.findMany({
        where: { date: { gte: d26w }, status: { not: "Cancelled" } },
        select: { date: true, total: true },
      });
      const series = weeklySeries(orders, 26).map((w) => w.value);
      const f = buildForecast(series, 12);
      if (f.lowConfidence && f.weeklyAvg === 0) {
        return "Not enough sales history yet to project forward — the forecast sharpens automatically as orders arrive. Check back after a few weeks of activity.";
      }
      return `Based on ${series.length} weeks of order history and a best-fit ${f.model} model (backtest MAE ${formatCurrency(f.modelMae)}): projected next 30 days ≈ ${formatCurrency(f.next30Days)} and next 90 days ≈ ${formatCurrency(f.next90Days)}. Weekly run-rate going forward: ${formatCurrency(f.weeklyAvg)}.${f.lowConfidence ? "\nNote: fewer than 8 non-zero weeks on record, so treat this as directional only." : ""}`;
    }

    /* ------- REVENUE THIS MONTH ------- */
    if (/(this month|month to date|mtd).*(revenue|sales)|revenue.*(this month|month to date)|sales.*(this month)|month revenue/.test(q)) {
      const agg = await db.order.aggregate({
        where: { date: { gte: startOfMonth }, status: { not: "Cancelled" } },
        _sum: { total: true },
        _count: true,
      });
      const rev = agg._sum.total ?? 0;
      return `Month-to-date revenue is ${formatCurrency(rev)} across ${agg._count} order${agg._count === 1 ? "" : "s"} (non-cancelled). Last full check of the books is always one click away in Reports → Sales.`;
    }

    /* ------- TODAY'S REVENUE ------- */
    if (/(today).*(revenue|sales)|revenue.*(today)|sales.*(today)/.test(q)) {
      const agg = await db.order.aggregate({
        where: { date: { gte: startOfDay }, status: { not: "Cancelled" } },
        _sum: { total: true },
        _count: true,
      });
      return `Today so far: ${formatCurrency(agg._sum.total ?? 0)} across ${agg._count} order${agg._count === 1 ? "" : "s"}.`;
    }

    /* ------- TOP PRODUCT ------- */
    if (/top (selling|product|sku)|best (seller|selling)|which product/.test(q)) {
      const items = await db.orderItem.findMany({
        where: { order: { date: { gte: d90 }, status: { not: "Cancelled" } } },
        select: { productId: true, qty: true, total: true, product: { select: { name: true } } },
      });
      const map = new Map<string, { name: string; qty: number; revenue: number }>();
      for (const it of items) {
        const cur = map.get(it.productId) || { name: it.product.name, qty: 0, revenue: 0 };
        cur.qty += it.qty;
        cur.revenue += it.total;
        map.set(it.productId, cur);
      }
      const top = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue)[0];
      if (!top) return "No sales in the last 90 days yet, so there's no top product to report.";
      return `Best performer in the last 90 days: ${top.name} — ${formatNumber(top.qty)} units, ${formatCurrency(top.revenue)} revenue.`;
    }

    /* ------- LOW STOCK ------- */
    if (/low stock|reorder|stock out|out of stock|running out/.test(q)) {
      const products = await db.product.findMany({ select: { name: true, stock: true, reorderLevel: true, unit: true } });
      const low = products.filter((p) => p.stock <= (p.reorderLevel || 0)).slice(0, 8);
      if (low.length === 0) return "Nothing is at or below reorder level right now — inventory looks healthy.";
      const lines = low.map((p) => `• ${p.name}: ${formatNumber(p.stock)} ${p.unit} (reorder at ${p.reorderLevel ?? 0})`);
      return `${low.length} SKU${low.length === 1 ? "" : "s"} need attention:\n${lines.join("\n")}\nSee the Smart restock table below for projected quantities.`;
    }

    /* ------- PENDING ORDERS ------- */
    if (/pending order|open order|unfulfilled/.test(q)) {
      const count = await db.order.count({ where: { status: { in: ["Pending", "Confirmed", "Processing"] } } });
      const stale = await db.order.count({
        where: { status: { in: ["Pending", "Confirmed", "Processing"] }, date: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
      });
      return count === 0
        ? "No pending orders — everything is shipped or settled."
        : `${count} order${count === 1 ? "" : "s"} still in Pending/Confirmed/Processing${stale > 0 ? `, of which ${stale} are older than a week and should be prioritized` : ""}.`;
    }

    /* ------- UNPAID / RECEIVABLES ------- */
    if (/unpaid|outstanding|receivable|not paid|collect/.test(q)) {
      const agg = await db.order.aggregate({
        where: { status: { not: "Cancelled" }, paymentStatus: "Unpaid" },
        _sum: { total: true },
        _count: true,
      });
      return `Outstanding on unpaid orders: ${formatCurrency(agg._sum.total ?? 0)} across ${agg._count} order${agg._count === 1 ? "" : "s"}. Prioritize the largest and oldest accounts first.`;
    }

    /* ------- TOP CUSTOMER ------- */
    if (/top customer|best customer|biggest (buyer|customer)/.test(q)) {
      const grouped = await db.order.groupBy({
        by: ["customerId"],
        where: { date: { gte: d90 }, status: { not: "Cancelled" } },
        _sum: { total: true },
        _count: true,
        orderBy: { _sum: { total: "desc" } },
        take: 1,
      });
      if (grouped.length === 0) return "No customer orders in the last 90 days.";
      const c = await db.customer.findUnique({ where: { id: grouped[0].customerId }, select: { name: true, shopName: true } });
      return `Top customer (90d): ${c?.shopName || c?.name || "—"} — ${formatCurrency(grouped[0]._sum.total ?? 0)} across ${grouped[0]._count} order${grouped[0]._count === 1 ? "" : "s"}.`;
    }

    /* ------- ATTENDANCE TODAY ------- */
    if (/present|absent|attendance/.test(q)) {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const rows = await db.attendance.findMany({ where: { date: today }, select: { status: true } });
      if (rows.length === 0) return "No attendance marked for today yet. Open Attendance to fill the register.";
      const count = (s: string) => rows.filter((r) => r.status === s).length;
      return `Today's register: ${count("Present")} present · ${count("Absent")} absent · ${count("Half Day")} half-day · ${count("Leave")} on leave.`;
    }

    /* ------- TOTAL PRODUCTS / CUSTOMERS ------- */
    if (/how many (products|skus)/.test(q)) {
      return `${await db.product.count()} products on the catalogue.`;
    }
    if (/how many (customers|clients)/.test(q)) {
      return `${await db.customer.count()} customers on file.`;
    }

    /* ------- FALLBACK ------- */
    return [
      "I can answer those from your live data. Try:",
      '• "What is revenue this month?"',
      '• "Forecast next 30 days"',
      '• "Top selling product?"',
      '• "Which products are low on stock?"',
      '• "Pending orders?"',
      '• "Unpaid orders?"',
      '• "Top customer?"',
      '• "Who is present today?"',
    ].join("\n");
  } catch (err) {
    console.error("askAi failed:", err);
    return "Something went wrong reading your data. Please try again.";
  }
}
