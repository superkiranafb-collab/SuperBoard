import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getFiles, uploadKey, MAX_UPLOAD_BYTES } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { items } = await getFiles().list({ prefix: "docs/", limit: 100 });
    const withUrls = await Promise.all(
      items.map(async (f) => ({
        key: f.key,
        size: f.size,
        contentType: f.contentType,
        lastModified: f.lastModified ?? null,
        url: await getFiles().url(f.key, { expiresIn: 3600 }),
      }))
    );
    withUrls.sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0));
    return NextResponse.json({ files: withUrls });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not list documents" },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a file to upload" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "File is larger than 4 MB" }, { status: 413 });
  }

  try {
    const key = uploadKey(file.name);
    const body = Buffer.from(await file.arrayBuffer());
    const info = await getFiles().upload(key, body, {
      contentType: file.type || "application/octet-stream",
    });
    return NextResponse.json({ ok: true, file: { key: info.key, size: info.size } });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload failed" },
      { status: 502 }
    );
  }
}
