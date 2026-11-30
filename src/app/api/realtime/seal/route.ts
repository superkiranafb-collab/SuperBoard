import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { realtime, recentOrdersSql } from "@/lib/realtime";

export const runtime = "nodejs";

// Seals the recent-orders live query for the calling user and hands it (with
// the branch's Realtime URL) to the browser. The seal is a short-lived bearer
// token — it never ships SQL or the realtime secret to the client.
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.NEON_REALTIME_SECRET) {
    return NextResponse.json({ error: "Realtime is not configured" }, { status: 200 });
  }
  try {
    const sealed = await realtime.seal({ query: recentOrdersSql() });
    return NextResponse.json({ sealed, url: process.env.NEON_REALTIME_URL ?? null });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not seal the query" },
      { status: 502 }
    );
  }
}
