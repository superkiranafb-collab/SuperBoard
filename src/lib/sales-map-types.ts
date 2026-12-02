export type SalesMapCustomer = { id: string; name: string; city: string; area: string; kind: "customer" | "distributor" | "superStockist"; revenue: number; orders: number; x: number | null; y: number | null; countryId: string | null; trend: number[] };
export type SalesMapSnapshot = { customers: SalesMapCustomer[]; months: string[]; updatedAt: string; days: number };
