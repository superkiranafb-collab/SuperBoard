// Server-side: resolve a Product.imageUrl to a displayable URL.
// - null/empty -> null
// - http(s) URL -> returned as-is
// - storage key (e.g. "docs/xyz.png") -> short-lived signed URL (best effort)
import { getFiles } from "@/lib/storage";

export async function resolveImageUrl(imageUrl: string | null | undefined): Promise<string | null> {
  if (!imageUrl) return null;
  const v = imageUrl.trim();
  if (!v) return null;
  if (v.startsWith("/api/images/")) return v;
  if (/^https?:\/\//i.test(v)) return v;
  try {
    return await getFiles().url(v, { expiresIn: 3600 });
  } catch {
    return null;
  }
}
