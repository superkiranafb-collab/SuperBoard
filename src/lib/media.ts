import { db } from "@/lib/db";
import { canAccess } from "@/lib/permissions";
export type ImageScope = "product" | "customer" | "supplier" | "employee" | "company" | "user";
export function mayEditImage(role: string, scope: string) {
  const modules = { product: "inventory", customer: "sales", supplier: "purchases", employee: "employees", company: "settings" } as const;
  if (scope === "user") return true;
  return Object.prototype.hasOwnProperty.call(modules, scope) && canAccess(role, modules[scope as keyof typeof modules]);
}
export async function imageFromForm(form: FormData, scope: ImageScope, field = "imageUrl") {
  if (!form.has(field)) return undefined;
  const value = String(form.get(field) || "").trim();
  if (!value) return null;
  if (value.startsWith("/api/images/")) {
    const id = value.slice("/api/images/".length);
    const image = await db.mediaAsset.findUnique({ where: { id }, select: { scope: true } });
    if (!image || image.scope !== scope) throw Error("Invalid image. Please upload it again.");
    return value;
  }
  // Legacy product storage keys and image URLs remain supported.
  if (scope === "product" && (/^https:\/\//i.test(value) || /^docs\/[a-zA-Z0-9._-]+$/.test(value))) return value;
  throw Error("Choose an image using the upload control.");
}

export function mayViewImage(role: string, scope: string) {
  if (scope === "user" || scope === "company") return true;
  if (scope === "product") return canAccess(role, "inventory") || canAccess(role, "sales") || canAccess(role, "purchases");
  if (scope === "customer") return canAccess(role, "sales") || canAccess(role, "crm") || canAccess(role, "distribution");
  return mayEditImage(role, scope);
}
