import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { cityCoords, displayArea } from "@/lib/geo";
import { projectPoint } from "@/lib/geo-project";
import { geoContains } from "d3-geo";
import countries from "@/lib/globe-countries.json";
import type { SalesMapCustomer, SalesMapSnapshot } from "@/lib/sales-map-types";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccess(user.role, "dashboard")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const requested = Number(request.nextUrl.searchParams.get("days") || 365);
  const days = [30, 90, 365].includes(requested) ? requested : 365;
  const until = new Date(); const since = new Date(until.getTime() - days * 86400000);
  try {
    const [customers, orders] = await Promise.all([
      db.customer.findMany({ select: { id: true, name: true, city: true, territory: true, active: true, isDistributor: true, isSuperStockist: true } }),
      db.order.findMany({ where: { status: { not: "Cancelled" }, date: { gte: since, lte: until } }, select: { customerId: true, date: true, total: true } }),
    ]);
    const monthDates: Date[] = [];
    for (let d = new Date(since.getFullYear(), since.getMonth(), 1); d <= until; d = new Date(d.getFullYear(), d.getMonth()+1, 1)) monthDates.push(d);
    const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
    const monthKeys = monthDates.map(key);
    const sales = new Map<string, { revenue: number; orders: number; trend: number[] }>();
    for (const o of orders) {
      const s = sales.get(o.customerId) ?? { revenue: 0, orders: 0, trend: monthKeys.map(() => 0) };
      s.revenue += o.total; s.orders++;
      const idx = monthKeys.indexOf(key(o.date)); if (idx >= 0) s.trend[idx] += o.total;
      sales.set(o.customerId, s);
    }
    const points: SalesMapCustomer[] = customers.filter(c => c.active || sales.has(c.id)).map(c => {
      const coords = cityCoords(c.city);
      const xy = coords ? projectPoint(coords[1], coords[0]) : null;
      const country = coords ? countries.features.find(f => geoContains(f as never, [coords[1], coords[0]])) : null;
      const s = sales.get(c.id);
      return { id: c.id, name: c.name, city: c.city || "Unknown city", area: displayArea(c.territory || c.city), kind: c.isSuperStockist ? "superStockist" : c.isDistributor ? "distributor" : "customer", revenue: s?.revenue ?? 0, orders: s?.orders ?? 0, x: xy?.[0] ?? null, y: xy?.[1] ?? null, countryId: country ? String(country.id) : null, trend: s?.trend ?? monthKeys.map(() => 0) };
    });
    const result: SalesMapSnapshot = { customers: points, months: monthDates.map(d => d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })), updatedAt: until.toISOString(), days };
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return NextResponse.json({ error: "Unable to load sales map" }, { status: 503 }); }
}
