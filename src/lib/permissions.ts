/**
 * Role-Based Access Control (RBAC)
 *
 * Server-side enforcement for every ERP module. Sidebar only *displays* what
 * the role can reach; pages and server actions MUST call `canAccess` /
 * `assertAccess` so direct URL / API access is rejected too.
 *
 * 12 roles — keep in sync with the role list in Settings → Users.
 */

export const ROLES = [
  "Admin",
  "Manager",
  "Sales",
  "Purchase",
  "Inventory",
  "Production",
  "QC",
  "Accounts",
  "Dispatch",
  "Super Stockist",
  "Distributor",
  "Staff",
] as const;

export type Role = (typeof ROLES)[number];

export const MODULES = [
  "dashboard",
  "crm",
  "quotations",
  "sales",
  "purchases",
  "inventory",
  "manufacturing",
  "finance",
  "reports",
  "employees",
  "attendance",
  "ai",
  "settings",
  "distribution",
] as const;

export type Module = (typeof MODULES)[number];

const ACCESS: Record<Module, Role[]> = {
  dashboard: [...ROLES],
  crm: ["Admin", "Manager", "Sales", "Staff"],
  quotations: ["Admin", "Manager", "Sales", "Accounts"],
  sales: ["Admin", "Manager", "Sales", "Dispatch", "Staff", "Accounts"],
  purchases: ["Admin", "Manager", "Purchase", "Accounts"],
  inventory: ["Admin", "Manager", "Inventory", "Purchase", "Production", "Dispatch", "QC", "Super Stockist", "Distributor"],
  manufacturing: ["Admin", "Manager", "Production", "QC", "Inventory"],
  finance: ["Admin", "Manager", "Accounts"],
  reports: ["Admin", "Manager", "Accounts", "Sales", "Purchase", "Production"],
  employees: ["Admin", "Manager"],
  attendance: ["Admin", "Manager"],
  ai: ["Admin", "Manager", "Sales", "Accounts"],
  settings: ["Admin"],
  distribution: ["Admin", "Manager", "Dispatch", "Super Stockist", "Distributor"],
};

/** Read any value defensively — unknown roles get the minimum surface. */
export function canAccess(role: string | null | undefined, module: Module): boolean {
  if (!role) return module === "dashboard";
  if (role === "Admin") return true;
  const allowed = ACCESS[module];
  return allowed.includes(role as Role);
}

export function assertAccess(role: string | null | undefined, module: Module) {
  if (!canAccess(role, module)) {
    throw new Error("You do not have permission to perform this action.");
  }
}

/** Roles that may approve high-impact workflows (quotations, POs, production). */
export const APPROVER_ROLES: Role[] = ["Admin", "Manager"];
export function isApprover(role: string | null | undefined) {
  return !!role && (APPROVER_ROLES as string[]).includes(role);
}

/** Human labels for select dropdowns. */
export const ROLE_OPTIONS = ROLES.map((r) => ({ value: r, label: r }));
