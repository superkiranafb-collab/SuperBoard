import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { cityCoords } from "@/lib/geo";
import type { GlobeSnapshot, GlobePoint, GlobeArc } from "@/lib/globe-types";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccess(user.role, "dashboard")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const until = new Date();
    const since = new Date(until); since.setFullYear(since.getFullYear() - 1);
    const [customers, totals] = await Promise.all([
      db.customer.findMany({ select: { id: true, name: true, city: true, active: true, isDistributor: true, isSuperStockist: true, assignedDistributorId: true } }),
      db.order.groupBy({ by: ["customerId"], where: { status: { not: "Cancelled" }, date: { gte: since, lte: until } }, _sum: { total: true }, _count: { _all: true } }),
    ]);
    const byId = new Map(customers.map(c => [c.id, c]));
    const sales = new Map(totals.map(t => [t.customerId, t]));
    const relevant = customers.filter(c => c.active || sales.has(c.id));
    const points: GlobePoint[] = [];
    const arcs: GlobeArc[] = [];
    for (const c of relevant) {
      const coords = cityCoords(c.city);
      if (!coords) continue;
      const s = sales.get(c.id);
      points.push({ id: c.id, name: c.name, city: c.city || "", lat: coords[0], lng: coords[1], revenue: s?._sum.total ?? 0, orders: s?._count._all ?? 0, kind: c.isSuperStockist ? "superStockist" : c.isDistributor ? "distributor" : "customer" });
      const distributor = c.assignedDistributorId ? byId.get(c.assignedDistributorId) : null;
      const origin = distributor ? cityCoords(distributor.city) : null;
      if (s && origin && (origin[0] !== coords[0] || origin[1] !== coords[1])) {
        arcs.push({ id: c.id, startLat: origin[0], startLng: origin[1], endLat: coords[0], endLng: coords[1], revenue: s._sum.total ?? 0 });
      }
    }
    const data: GlobeSnapshot = { points, arcs, customers: relevant.length, distributors: relevant.filter(c => c.isDistributor || c.isSuperStockist).length, orders: totals.reduce((n,s) => n+s._count._all,0), revenue: totals.reduce((n,s) => n+(s._sum.total ?? 0),0), unmapped: relevant.length-points.length, updatedAt: until.toISOString() };
    return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to refresh globe data" }, { status: 503 });
  }
}
