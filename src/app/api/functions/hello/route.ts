import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";

// Server-side ping for the deployed Neon Function `hello`. The URL is derived
// from env (branch id + host suffix) — nothing secret, works wherever the env is pulled.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url =
    process.env.NEON_FUNCTION_HELLO_URL ||
    (process.env.NEON_BRANCH_ID && process.env.NEON_FUNCTION_HOST_SUFFIX
      ? `https://${process.env.NEON_BRANCH_ID}-hello${process.env.NEON_FUNCTION_HOST_SUFFIX}`
      : null);
  if (!url) {
    return NextResponse.json({ ok: false, error: "Function URL not configured" }, { status: 200 });
  }

  const started = Date.now();
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const body = (await res.text()).slice(0, 200);
    return NextResponse.json({ ok: res.ok, status: res.status, body, ms: Date.now() - started, url });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      error: e instanceof Error ? e.message : "Function unreachable",
      ms: Date.now() - started,
      url,
    });
  }
}
