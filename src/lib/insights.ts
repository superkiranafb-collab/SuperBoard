/**
 * Rule-driven natural-language insight engine.
 * Turns live ERP state into short, plain-English observations.
 * Pure functions — all data is passed in.
 */
import { formatCurrency, formatNumber } from "@/lib/utils";

export type Insight = {
  tone: "emerald" | "amber" | "rose" | "blue";
  title: string;
  detail: string;
};

export function buildInsights(input: {
  revenue90: number;
  revenuePrev90: number;
  orders90: number;
  aovNow: number;
  aovPrev: number;
  bestWeekday: { label: string; revenue: number } | null;
  topProductShare: { name: string; share: number } | null;
  pendingOrders: number;
  pendingAging7: number;
  unpaidOrders: number;
  unpaidValue: number;
  lowStockCount: number;
  absenteeismRate: number | null; // 0..1, null when no attendance data
  churnedCustomers: number;
}): Insight[] {
  const out: Insight[] = [];

  // Revenue momentum
  if (input.revenuePrev90 > 0) {
    const delta = ((input.revenue90 - input.revenuePrev90) / input.revenuePrev90) * 100;
    const dir = delta >= 0 ? "up" : "down";
    out.push({
      tone: delta >= 0 ? "emerald" : "rose",
      title: `Revenue ${dir} ${Math.abs(delta).toFixed(1)}% vs prior 90 days`,
      detail: `Last 90 days: ${formatCurrency(input.revenue90)} across ${formatNumber(input.orders90)} orders (prior 90 days: ${formatCurrency(input.revenuePrev90)}).`,
    });
  } else if (input.revenue90 > 0) {
    out.push({
      tone: "blue",
      title: "Sales are live — no prior 90-day baseline yet",
      detail: `Last 90 days: ${formatCurrency(input.revenue90)} across ${formatNumber(input.orders90)} orders. A baseline comparison will appear once you have two full quarters of data.`,
    });
  }

  // AOV trend
  if (input.aovPrev > 0 && input.aovNow > 0) {
    const delta = ((input.aovNow - input.aovPrev) / input.aovPrev) * 100;
    out.push({
      tone: delta >= 0 ? "emerald" : "amber",
      title: `Average order value ${delta >= 0 ? "grew" : "slipped"} ${Math.abs(delta).toFixed(1)}%`,
      detail: `₹${Math.round(input.aovNow).toLocaleString("en-IN")} per order now vs ₹${Math.round(input.aovPrev).toLocaleString("en-IN")} before. Bundles and minimum-order slabs lift this lever fast.`,
    });
  }

  // Best selling weekday
  if (input.bestWeekday) {
    out.push({
      tone: "blue",
      title: `${input.bestWeekday.label} is your strongest day`,
      detail: `${formatCurrency(input.bestWeekday.revenue)} of revenue lands on ${input.bestWeekday.label}s. Time delivery promises and picker capacity around it.`,
    });
  }

  // Product concentration
  if (input.topProductShare) {
    const s = input.topProductShare.share;
    out.push({
      tone: s >= 50 ? "amber" : "blue",
      title: `"${input.topProductShare.name}" drives ${s.toFixed(0)}% of revenue`,
      detail: s >= 50
        ? "Heavy concentration in one SKU — a stockout directly hits the top line. Keep cover ≥ 30 days and negotiate supply security."
        : "Healthy-ish mix, still worth tracking — attach a margin view to every top-SKU push.",
    });
  }

  // Pending orders
  if (input.pendingOrders > 0) {
    out.push({
      tone: input.pendingAging7 > 0 ? "rose" : "amber",
      title: `${input.pendingOrders} pending orders${input.pendingAging7 > 0 ? `, ${input.pendingAging7} older than a week` : ""}`,
      detail: "Work the oldest first — every pending day delays delivery and cash. Dispatch them or update the status so the pipeline is honest.",
    });
  }

  // Unpaid receivables
  if (input.unpaidValue > 0) {
    out.push({
      tone: "amber",
      title: `${formatCurrency(input.unpaidValue)} outstanding across ${input.unpaidOrders} unpaid orders`,
      detail: "Send WhatsApp/call reminders before dispatch cut-off; offer UPI-on-delivery and early-pay slabs to shrink this number.",
    });
  }

  // Low stock
  if (input.lowStockCount > 0) {
    out.push({
      tone: "rose",
      title: `${input.lowStockCount} SKU${input.lowStockCount === 1 ? "" : "s"} at or below reorder level`,
      detail: "See the smart restock table below — quantities there already account for 30-day projected demand.",
    });
  }

  // Absenteeism
  if (input.absenteeismRate !== null && input.absenteeismRate > 0.15) {
    out.push({
      tone: "amber",
      title: `Absenteeism running at ${(input.absenteeismRate * 100).toFixed(0)}%`,
      detail: "Above 15% — cross-check the Attendance module by member and beat; consecutive leaves often signal route allocation problems.",
    });
  }

  // Churn risk
  if (input.churnedCustomers > 0) {
    out.push({
      tone: "amber",
      title: `${input.churnedCustomers} customer${input.churnedCustomers === 1 ? "" : "s"} gone quiet`,
      detail: "Ordered before but silent for 60+ days. A simple reorder call with a loyalty slab brings most of these back.",
    });
  }

  return out.slice(0, 8);
}
