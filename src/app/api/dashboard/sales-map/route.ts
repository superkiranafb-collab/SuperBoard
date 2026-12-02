import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { db } from "@/lib/db";
import { cityCoords, displayArea } from "@/lib/geo";
import { addressHash, addressQuery, geocoderConfig } from "@/lib/address-geocoding";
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
      db.customer.findMany({ select: { id: true, name: true, city: true, territory: true, address: true, village: true, district: true, state: true, postalCode: true, country: true, active: true, isDistributor: true, isSuperStockist: true } }),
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
    const caches = await db.geocodeCache.findMany({ where: { id: { in: customers.map(addressHash) } } });
    const cacheMap = new Map(caches.map(c => [c.id,c]));
    const points: SalesMapCustomer[] = customers.filter(c => c.active || sales.has(c.id)).map(c => {
      const cache = cacheMap.get(addressHash(c));
      const resolved = cache?.latitude != null && cache.longitude != null;
      const fallback = cityCoords(c.city);
      const s = sales.get(c.id);
      return { id: c.id, name: c.name, city: c.city || "Unknown city", area: displayArea(c.territory || c.village || c.city), address: c.address || "", village: c.village || cache?.village || "", district: c.district || cache?.district || "", state: c.state || cache?.state || "", postalCode: c.postalCode || "", kind: c.isSuperStockist ? "superStockist" : c.isDistributor ? "distributor" : "customer", revenue: s?.revenue ?? 0, orders: s?.orders ?? 0, latitude: resolved ? cache!.latitude : fallback?.[0] ?? null, longitude: resolved ? cache!.longitude : fallback?.[1] ?? null, locationZoom: !resolved ? 11 : /state|region|country/.test(cache?.precision || "") ? 6 : /county|district/.test(cache?.precision || "") ? 9 : /city|town|municipality/.test(cache?.precision || "") ? 11 : /village|suburb|hamlet/.test(cache?.precision || "") ? 14 : 16, locationStatus: resolved ? cache!.status : cache?.status || (fallback ? "city_approximate" : "pending"), locationLabel: resolved ? `${cache!.status === "ambiguous" ? "Needs review" : "Automatic match"} · ${cache!.precision || "approximate"} · ${cache!.displayName || ""}` : fallback ? "Approximate city centre — not the shop address" : "Address not located", trend: s?.trend ?? monthKeys.map(() => 0) };
    });
    const pending = customers.filter(c => { const cache = cacheMap.get(addressHash(c)); return c.active && addressQuery(c) && (!cache || ((cache.status === "error" || cache.status === "processing") && cache.updatedAt.getTime() < Date.now()-86400000)); }).length;
    const result: SalesMapSnapshot = { customers: points, months: monthDates.map(d => d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })), updatedAt: until.toISOString(), days, geocoderConfigured: !!(await geocoderConfig()), geocodingPending: pending, canGeocode: canAccess(user.role,"sales") || canAccess(user.role,"settings"), tileUrl: process.env.MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", tileAttribution: process.env.MAP_TILE_ATTRIBUTION || "© OpenStreetMap contributors" };
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return NextResponse.json({ error: "Unable to load sales map" }, { status: 503 }); }
}
