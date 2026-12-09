export type GlobePoint = { id: string; name: string; city: string; lat: number; lng: number; revenue: number; orders: number; kind: "customer" | "distributor" | "superStockist" };
export type GlobeArc = { id: string; startLat: number; startLng: number; endLat: number; endLng: number; revenue: number };
export type GlobeSnapshot = { points: GlobePoint[]; arcs: GlobeArc[]; customers: number; distributors: number; orders: number; revenue: number; unmapped: number; updatedAt: string };
