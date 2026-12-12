"use client";

import RecordImage from "@/components/RecordImage";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  LayoutGrid,
  ShoppingCart,
  Truck,
  Package,
  Users,
  Building2,
  Briefcase,
  Wallet,
  BarChart3,
  Settings,
  LifeBuoy,
  ChevronDown,
  MoreHorizontal,
  X,
  UserPlus,
  KanbanSquare,
  FileText,
  Factory,
  ListTree,
  ClipboardCheck,
  CalendarCheck2,
  Sparkles,
  FileSignature,
  Receipt,
  Banknote,
  PackageCheck,
  Undo2,
  Upload,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth";
import { canAccess, type Module } from "@/lib/permissions";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutGrid;
  badge?: number;
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-3 pt-5 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-400 flex items-center justify-between">
      {children}
      <ChevronDown size={12} className="text-ink-400" />
    </p>
  );
}

export default function Sidebar({
  open,
  onClose,
  user,
  companyName,
  pendingOrders,
  activeStaff,
}: {
  open: boolean;
  onClose: () => void;
  user: SessionUser;
  companyName: string;
  pendingOrders: number;
  activeStaff: number;
}) {
  const pathname = usePathname();
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(asideRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
    ) ?? []).filter((element) => element.getClientRects().length > 0);
    focusable().find((element) => element.getAttribute("aria-label") === "Close menu")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const elements = focusable();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  const role = user.role;
  const can = (mod: Module) => canAccess(role, mod);

  const menu: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
    ...(["Admin", "Manager", "Accounts"].includes(role) ? [{ href: "/golden-grain", label: "Golden Grain Ledger", icon: Banknote }] : []),
    ...(can("crm") || can("sales") || can("inventory") || can("purchases") || can("manufacturing") || can("employees") || can("finance") ? [{ href: "/imports", label: "Import Data", icon: Upload }] : []),
  ];

  const crm: NavItem[] = can("crm")
    ? [
        { href: "/leads", label: "Leads", icon: UserPlus },
        { href: "/leads/pipeline", label: "Pipeline", icon: KanbanSquare },
      ]
    : [];

  const ordersGroup: NavItem[] = [
    ...(can("sales")
      ? [{ href: "/sales", label: "Orders", icon: ShoppingCart, badge: pendingOrders }]
      : []),
    ...(can("quotations")
      ? [{ href: "/quotations", label: "Estimates / Quotation", icon: FileText }]
      : []),
    ...(can("sales")
      ? [
          { href: "/proforma", label: "Proforma", icon: FileSignature },
          { href: "/invoices", label: "Invoice", icon: Receipt },
          { href: "/payments", label: "Payments", icon: Banknote },
          { href: "/challans", label: "Delivery Challan", icon: PackageCheck },
          { href: "/returns", label: "Sales Return", icon: Undo2 },
        ]
      : []),
    ...(can("purchases")
      ? [{ href: "/purchases", label: "Purchases", icon: Truck }]
      : []),
    ...(can("inventory")
      ? [{ href: "/inventory", label: "Products & SKU", icon: Package }]
      : []),
  ];

  const manufacturing: NavItem[] = can("manufacturing")
    ? [
        { href: "/manufacturing", label: "Overview", icon: Factory },
        { href: "/manufacturing/bom", label: "Bill of Materials", icon: ListTree },
        {
          href: "/manufacturing/production-orders",
          label: "Production Orders",
          icon: ClipboardCheck,
        },
      ]
    : [];

  const directory: NavItem[] = [
    ...(can("sales") ? [{ href: "/customers", label: "Customers", icon: Users }] : []),
    ...(can("purchases") ? [{ href: "/suppliers", label: "Suppliers", icon: Building2 }] : []),
    ...(can("employees")
      ? [{ href: "/employees", label: "Team", icon: Briefcase, badge: activeStaff }]
      : []),
    ...(can("attendance")
      ? [{ href: "/attendance", label: "Attendance", icon: CalendarCheck2 }]
      : []),
  ];

  const performance: NavItem[] = [
    ...(can("finance")
      ? [{ href: "/finance", label: "Finance", icon: Wallet }]
      : []),
    ...(can("reports")
      ? [{ href: "/reports", label: "Reports", icon: BarChart3 }]
      : []),
    ...(can("ai")
      ? [{ href: "/ai", label: "AI Insights", icon: Sparkles }]
      : []),
  ];

  const groups: { label?: string; items: NavItem[] }[] = [
    { items: menu },
    { label: "CRM", items: crm },
    { label: "Orders", items: ordersGroup },
    { label: "Manufacturing", items: manufacturing },
    { label: "Directory", items: directory },
    { label: "Performance", items: performance },
  ].filter((g) => g.items.length > 0);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const renderItem = (item: NavItem) => {
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onClose}
        className={cn(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition",
          active
            ? "bg-brand-black text-white shadow-pill"
            : "text-ink-600 hover:bg-canvas hover:text-ink-900"
        )}
      >
        <item.icon
          size={18}
          strokeWidth={1.9}
          className={active ? "text-pastel-green" : "text-ink-400"}
        />
        <span className="truncate">{item.label}</span>
        {typeof item.badge === "number" && item.badge > 0 && (
          <span
            className={cn(
              "ml-auto min-w-6 h-6 px-1.5 rounded-full text-[10px] font-extrabold flex items-center justify-center",
              active
                ? "bg-pastel-green text-pastel-green-ink"
                : "bg-pastel-amber text-pastel-amber-ink"
            )}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-brand-black/40 backdrop-blur-[2px] z-30 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        ref={asideRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? "Main navigation" : undefined}
        className={cn(
          "erp-sidebar fixed inset-y-0 left-0 z-40 w-[min(268px,calc(100vw_-_2rem))] max-h-[100dvh] bg-white border-r border-line flex flex-col transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* Brand row */}
        <div className="flex items-center justify-between gap-2 pl-4 pr-3 h-[68px] border-b border-line">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <img src="/supergate-logo.webp" alt="SuperGate logo" className="w-10 h-10 rounded-xl object-cover" />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="font-extrabold text-[15px] leading-none text-ink-900 truncate">
                  SuperGate
                </span>
                <span className="text-[9px] font-extrabold bg-pastel-green text-pastel-green-ink rounded-md px-1.5 py-0.5">
                  PRO
                </span>
              </span>
              <span className="block text-[9px] text-ink-400 tracking-[0.18em] uppercase mt-1">
                Business Suite
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <ChevronDown size={16} className="text-ink-400 hidden lg:block" />
            <button
              onClick={onClose}
              className="lg:hidden w-9 h-9 flex items-center justify-center text-ink-500 hover:text-ink-900"
              aria-label="Close menu"
            >
              <X size={19} />
            </button>
          </div>
        </div>

        {/* Workspace switcher */}
        <div className="px-3 pt-4">
          <SectionLabel>Workspace</SectionLabel>
          <Link
            href="/settings"
            className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2.5 text-[13px] font-semibold text-ink-800 hover:bg-[#E9EFF8] transition"
          >
            <span className="truncate">Retail store</span>
            <ChevronDown size={14} className="text-ink-400 shrink-0" />
          </Link>
        </div>

        {/* Nav groups */}
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {groups.map((group, i) => (
            <div key={i}>
              {group.label ? (
                <SectionLabel>{group.label}</SectionLabel>
              ) : (
                <div className="pt-3" />
              )}
              <div className="space-y-1 mt-1">{group.items.map(renderItem)}</div>
            </div>
          ))}
        </nav>

        {/* Footer links */}
        <div className="border-t border-line px-3 py-3 space-y-1">
          {canAccess(role, "settings") && (
            <Link
              href="/settings"
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition",
                isActive("/settings")
                  ? "bg-brand-black text-white"
                  : "text-ink-600 hover:bg-canvas hover:text-ink-900"
              )}
            >
              <Settings
                size={18}
                strokeWidth={1.9}
                className={isActive("/settings") ? "text-pastel-green" : "text-ink-400"}
              />
              Settings
            </Link>
          )}
          <Link
            href="/settings"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-ink-600 hover:bg-canvas hover:text-ink-900 transition"
          >
            <LifeBuoy size={18} strokeWidth={1.9} className="text-ink-400" />
            Help &amp; support
          </Link>
        </div>

        {/* User card */}
        <div className="border-t border-line px-4 py-3 flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-pastel-blue text-pastel-blue-ink text-[11px] font-extrabold flex items-center justify-center">
            <RecordImage src={user.avatar} name={user.name} className="w-9 h-9"/>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-extrabold text-ink-900 truncate">
              {user.name}
            </span>
            <span className="block text-[10.5px] text-ink-500 truncate">
              {user.email}
            </span>
          </span>
          <Link
            href="/settings"
            aria-label="Account settings"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-400 hover:bg-canvas hover:text-ink-900 transition"
          >
            <MoreHorizontal size={17} />
          </Link>
        </div>
      </aside>
    </>
  );
}
