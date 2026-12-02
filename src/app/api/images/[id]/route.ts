import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { mayViewImage } from "@/lib/media";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{id:string}> }) {
  const session = await getSession();
  if (!session) return new NextResponse(null, { status: 401 });
  const {id} = await params;
  const image = await db.mediaAsset.findUnique({where:{id}});
  if (image && !mayViewImage(session.role, image.scope)) return new NextResponse(null, { status: 403 });
  if (!image) return new NextResponse(null,{status:404});
  return new NextResponse(new Uint8Array(image.content), { headers: { "Content-Type":image.mime, "Cache-Control":"private, max-age=3600", "X-Content-Type-Options":"nosniff", "Content-Security-Policy":"default-src 'none'; sandbox" } });
}
