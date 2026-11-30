import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getFiles, UPLOADS_PREFIX } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { key } = await req.json().catch(() => ({}));
  if (typeof key !== "string" || !key.startsWith(UPLOADS_PREFIX)) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }
  try {
    await getFiles().delete(key);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Delete failed" },
      { status: 502 }
    );
  }
}
