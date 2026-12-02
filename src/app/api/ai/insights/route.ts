import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const BILLING_URL = "https://console.neon.tech";

// Neon AI Gateway — OpenAI-compatible endpoint on the branch. Free-plan
// accounts get the full catalog, but every model stays disabled until the
// organization buys prepaid AI Gateway credits; we surface exactly that state.
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const base = process.env.NEON_AI_GATEWAY_BASE_URL;
  const token = process.env.NEON_AI_GATEWAY_TOKEN;
  if (!base || !token) {
    return NextResponse.json({ ok: false, reason: "not_configured", detail: "AI Gateway env vars are missing on this deployment." });
  }

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [monthOrders, prevOrders, products, topItems] = await Promise.all([
    db.order.findMany({
      where: { status: { not: "Cancelled" }, date: { gte: monthStart } },
      select: { total: true },
    }),
    db.order.findMany({
      where: { status: { not: "Cancelled" }, date: { gte: prevMonthStart, lt: monthStart } },
      select: { total: true },
    }),
    db.product.findMany({ select: { stock: true, reorderLevel: true, name: true } }),
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { status: { not: "Cancelled" }, date: { gte: monthStart } } },
      _sum: { qty: true },
      orderBy: { _sum: { qty: "desc" } },
      take: 3,
    }),
  ]);

  const revenue = monthOrders.reduce((s, o) => s + o.total, 0);
  const prevRevenue = prevOrders.reduce((s, o) => s + o.total, 0);
  const lowStock = products.filter((p) => p.stock <= p.reorderLevel).length;
  const topNames = topItems.length
    ? (await db.product.findMany({ where: { id: { in: topItems.map((t) => t.productId) } }, select: { id: true, name: true } }))
        .map((p) => p.name)
    : [];
  const avgTicket = monthOrders.length ? Math.round(revenue / monthOrders.length) : 0;
  const momPct = prevRevenue > 0 ? Math.round(((revenue - prevRevenue) / prevRevenue) * 100) : null;

  const dataBlock = [
    `Revenue this month: ₹${Math.round(revenue)}`,
    `Last month (full): ₹${Math.round(prevRevenue)}`,
    momPct === null ? "MoM change: n/a" : `MoM change: ${momPct > 0 ? "+" : ""}${momPct}%`,
    `Orders this month: ${monthOrders.length}`,
    `Average ticket: ₹${avgTicket}`,
    `Low-stock products (at/below reorder level): ${lowStock}`,
    `Top sellers this month: ${topNames.join(", ") || "no sales data yet"}`,
  ].join("\n");

  const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  // Pick the first model this account can actually serve.
  let model: string | null = null;
  let recoveryUrl = BILLING_URL;
  try {
    const res = await fetch(`${base}/v1/models`, { headers: auth, cache: "no-store" });
    const list = (await res.json()) as { data?: Array<{ id: string; enabled?: boolean; recovery_url?: string }> };
    const models = list.data ?? [];
    const enabled = models.find((m) => m.enabled === true);
    if (enabled) model = enabled.id;
    else if (models[0]?.recovery_url) recoveryUrl = models[0].recovery_url;
  } catch {
    return NextResponse.json({ ok: false, reason: "catalog_unreachable", detail: "Could not reach the AI Gateway model catalog." });
  }

  if (!model) {
    return NextResponse.json({
      ok: false,
      reason: "paid_plan_required",
      detail: "Every catalog model is disabled until the organization buys prepaid AI Gateway credits (works on the Free plan too).",
      recoveryUrl,
    });
  }

  const completion = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      model,
      max_tokens: 160,
      messages: [
        { role: "system", content: "You are SuperGate ERP's retail analyst for an Indian FMCG/retail business. Reply in plain text, max 60 words, one concrete action. No markdown." },
        { role: "user", content: `Here are live numbers:\n${dataBlock}\n\nGive the single most important insight for the owner and one action to take.` },
      ],
    }),
  });

  if (!completion.ok) {
    const text = (await completion.text()).slice(0, 300);
    return NextResponse.json({ ok: false, reason: "gateway_error", status: completion.status, detail: text });
  }
  const json = (await completion.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content?.trim();
  return NextResponse.json({ ok: true, model, text: text || "No insight returned." });
}
