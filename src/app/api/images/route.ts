import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { mayEditImage } from "@/lib/media";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  try {
    const form = await req.formData(); const scope = String(form.get("scope") || "");
    if (!mayEditImage(session.role, scope)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 1024*1024) return NextResponse.json({ error: "Choose a PNG, JPEG or WebP image up to 1 MB." }, { status: 400 });
    const content = Buffer.from(await file.arrayBuffer());
    const mime = content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "image/png" : content[0] === 255 && content[1] === 216 && content[2] === 255 ? "image/jpeg" : content.toString("ascii",0,4)==="RIFF" && content.toString("ascii",8,12)==="WEBP" ? "image/webp" : null;
    if (!mime || file.type !== mime) return NextResponse.json({ error: "Only valid PNG, JPEG and WebP images are supported." }, { status: 400 });
    const image = await db.mediaAsset.create({ data: { scope, mime, content, createdBy: session.id }, select: { id: true } });
    return NextResponse.json({ url: `/api/images/${image.id}` });
  } catch { return NextResponse.json({ error: "Image upload failed. Please try again." }, { status: 500 }); }
}
