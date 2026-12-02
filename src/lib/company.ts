import { db } from "@/lib/db";

export type CompanyInfo = {
  name: string;
  logo?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
};

const KEYS = ["company_name", "company_address", "company_phone", "company_email", "company_gstin", "company_logo"] as const;

/** Company identity from Settings → printed document header. Falls back sensibly. */
export async function getCompany(): Promise<CompanyInfo> {
  const rows = await db.setting.findMany({ where: { key: { in: [...KEYS] } } });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    name: (map.get("company_name") || "SuperGate").trim().replace(/tajnova/ig, "SuperGate"),
    logo: map.get("company_logo") || "/supergate-logo.webp",
    address: map.get("company_address") || undefined,
    phone: map.get("company_phone") || undefined,
    email: map.get("company_email") || undefined,
    gstin: map.get("company_gstin") || undefined,
  };
}

export function customerAddressLines(c: {
  shopName?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  mobile?: string | null;
  gstin?: string | null;
}): string[] {
  const lines: string[] = [];
  if (c.address) lines.push(c.address + (c.city ? `, ${c.city}` : ""));
  else if (c.city) lines.push(c.city);
  const phone = c.mobile || c.phone;
  if (phone) lines.push(`Phone: ${phone}`);
  if (c.gstin) lines.push(`GSTIN: ${c.gstin}`);
  return lines;
}
