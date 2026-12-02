import { createHash, createDecipheriv } from "node:crypto";
import { db } from "@/lib/db";
export type AddressRecord = { address?: string | null; village?: string | null; city?: string | null; district?: string | null; state?: string | null; postalCode?: string | null; country?: string | null };
export function addressQuery(c: AddressRecord) { return [...new Set([c.address,c.village,c.city,c.district,c.state,c.postalCode,c.country].map(v=>v?.trim()).filter(Boolean))].join(", "); }
export function addressHash(c: AddressRecord) { return createHash("sha256").update(addressQuery(c).toLowerCase().replace(/\s+/g," ")).digest("hex"); }
export async function geocoderConfig() {
  let apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey && process.env.JWT_SECRET) {
    const saved = await db.setting.findUnique({ where: { key: "geocoder_api_key_encrypted" } });
    if (saved?.value) {
      try {
        const [iv,tag,body] = saved.value.split(".").map(v=>Buffer.from(v,"base64"));
        const key = createHash("sha256").update(process.env.JWT_SECRET).digest();
        const decipher = createDecipheriv("aes-256-gcm",key,iv);decipher.setAuthTag(tag);
        apiKey = Buffer.concat([decipher.update(body),decipher.final()]).toString();
      } catch { /* Secret rotation requires the admin to save the provider key again. */ }
    }
  }
  if (apiKey) return { provider: "geoapify", endpoint: "https://api.geoapify.com/v1/geocode/search", apiKey };
  if (process.env.PRIVATE_NOMINATIM_URL) {
    try { const url = new URL(process.env.PRIVATE_NOMINATIM_URL); if (url.protocol === "https:" && !/(^|\.)openstreetmap\.org$/i.test(url.hostname)) return { provider:"private-nominatim",endpoint:url.href }; } catch { /* Invalid config stays disabled. */ }
  }
  return null;
}
