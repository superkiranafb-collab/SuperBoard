// Neon Realtime — server instance. The sealed query this produces is what the
// browser subscribes to over wss (see /api/realtime/seal and LiveOrderFeed).
import { createRealtime, rawSql } from "@neon/realtime/server";

export const realtime = createRealtime({
  secret: process.env.NEON_REALTIME_SECRET!,
  db: "neondb",
});

export type LiveOrderRow = {
  id: string;
  number: string;
  status: string;
  total: number | string;
  date: string;
  customer_name: string;
};

// Single SELECT, no semicolon (Realtime requirement). Casts keep every column
// scalar so the client needs no type parsers.
export function recentOrdersSql() {
  return rawSql<LiveOrderRow>(
    `SELECT o.id, o.number, o.status, o.total::float AS total, to_char(o.date, 'YYYY-MM-DD') AS date, c.name AS customer_name
     FROM "Order" o JOIN "Customer" c ON c.id = o."customerId"
     ORDER BY o.date DESC LIMIT 6`
  );
}
