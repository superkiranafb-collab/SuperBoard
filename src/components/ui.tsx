/* From Uiverse.io by xueyuantan - https://uiverse.io/xueyuantan/rotten-pig-19
MIT License, Copyright (c) xueyuantan (????) */
import ImportShortcut from "@/components/ImportShortcut";
import { cloneElement, isValidElement, useId, type ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

/* ------------------------------ Form controls ----------------------------- */

export const inputClass =
  "w-full min-w-0 rounded-xl border border-line bg-white px-3.5 py-2.5 text-base sm:text-sm outline-none focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/15 transition placeholder:text-ink-400";

export const labelClass =
  "block text-[11px] font-bold text-ink-500 mb-1.5 uppercase tracking-wider";

export const btnPrimary =
  "erp-uiverse-button inline-flex items-center justify-center gap-2 bg-brand-black hover:bg-ink-800 text-white text-sm font-semibold rounded-xl px-4 py-2.5 transition disabled:opacity-60 shadow-pill";

export const btnSecondary =
  "erp-uiverse-button inline-flex items-center justify-center gap-2 bg-white hover:bg-canvas border border-line text-ink-800 text-sm font-semibold rounded-xl px-4 py-2.5 transition";

export const btnDanger =
  "erp-uiverse-button inline-flex items-center justify-center gap-2 bg-pastel-red hover:bg-[#FAD9D5] text-pastel-red-ink text-sm font-semibold rounded-xl px-3 py-2 transition";

export function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  const controlId = useId();
  const nativeControl = isValidElement(children) && ["input", "select", "textarea"].includes(children.type as string);
  const control = nativeControl
    ? cloneElement(children as ReactElement<{ id?: string }>, { id: controlId })
    : children;
  return (
    <div className={className}>
      <label className={labelClass} htmlFor={nativeControl ? controlId : undefined}>{label}</label>
      {control}
    </div>
  );
}

/* ---------------------------------- Pieces --------------------------------- */

/** Small eyebrow / overline text used above section titles. */
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-ink-400">
      {children}
    </p>
  );
}

/** Pastel delta pill shown next to KPI values and stats. */
export function DeltaPill({
  value,
  trend,
}: {
  value: string;
  trend: "up" | "down" | "flat";
}) {
  const styles = {
    up: "bg-pastel-green text-pastel-green-ink",
    down: "bg-pastel-red text-pastel-red-ink",
    flat: "bg-canvas text-ink-500",
  } as const;
  const Icon = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-bold",
        styles[trend]
      )}
    >
      <Icon size={12} strokeWidth={2.5} />
      {value}
    </span>
  );
}

/** Rounded-square icon chip used on cards and KPIs. */
export function IconChip({
  icon: Icon,
  tone = "green",
  className,
}: {
  icon: LucideIcon;
  tone?: "green" | "blue" | "amber" | "red" | "indigo" | "slate";
  className?: string;
}) {
  const tones = {
    green: "bg-pastel-green text-pastel-green-ink",
    blue: "bg-pastel-blue text-pastel-blue-ink",
    amber: "bg-pastel-amber text-pastel-amber-ink",
    red: "bg-pastel-red text-pastel-red-ink",
    indigo: "bg-pastel-indigo text-pastel-indigo-ink",
    slate: "bg-canvas text-ink-500",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-2xl",
        tones[tone],
        className
      )}
    >
      <Icon size={19} strokeWidth={1.9} />
    </span>
  );
}

/* --------------------------------- Layout --------------------------------- */

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end sm:justify-between gap-3 sm:gap-4 mb-5 sm:mb-6 min-w-0">
      <div className="min-w-0">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="text-2xl sm:text-[26px] leading-8 font-extrabold tracking-tight text-ink-900 mt-1 break-words">
          {title}
        </h1>
        {subtitle && <p className="text-sm text-ink-500 mt-1">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto [&>*]:max-w-full"><ImportShortcut />{action}</div>
    </div>
  );
}

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "erp-reference-card bg-surface rounded-2xl border border-line shadow-card",
        className
      )}
    >
      {children}
    </div>
  );
}

/** Card header row: icon chip + title/subtitle + right-side slot. */
export function CardHeader({
  icon,
  title,
  subtitle,
  right,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-5 pt-5">
      <div className="flex items-center gap-3 min-w-0">
        {icon && <IconChip icon={icon} tone="slate" className="h-9 w-9 rounded-xl" />}
        <div className="min-w-0">
          <h2 className="text-[15px] font-extrabold text-ink-900 leading-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-ink-500 mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "green",
  delta,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: LucideIcon;
  tone?: "green" | "blue" | "amber" | "red" | "indigo" | "emerald" | "rose";
  delta?: { value: string; trend: "up" | "down" | "flat" };
}) {
  const tones: Record<string, "green" | "blue" | "amber" | "red" | "indigo"> = {
    emerald: "green",
    blue: "blue",
    amber: "amber",
    rose: "red",
    indigo: "indigo",
    green: "green",
    red: "red",
  };
  return (
    <Card className="erp-summary-card p-5">
      <div className="flex items-start justify-between gap-3">
        {Icon && <IconChip icon={Icon} tone={tones[tone] ?? "green"} />}
        {delta && <DeltaPill value={delta.value} trend={delta.trend} />}
      </div>
      <p className="mt-3 text-[26px] leading-7 font-extrabold tracking-tight text-ink-900">
        {value}
      </p>
      <p className="mt-1 text-[11px] font-semibold text-ink-500">
        {label}
        {sub && <span className="text-ink-400 font-medium"> · {sub}</span>}
      </p>
    </Card>
  );
}

/* ---------------------------------- Badge --------------------------------- */

const TONE_CLASSES = {
  emerald: "bg-pastel-green text-pastel-green-ink",
  amber: "bg-pastel-amber text-pastel-amber-ink",
  rose: "bg-pastel-red text-pastel-red-ink",
  blue: "bg-pastel-blue text-pastel-blue-ink",
  indigo: "bg-pastel-indigo text-pastel-indigo-ink",
  slate: "bg-canvas text-ink-500",
} as const;

export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: keyof typeof TONE_CLASSES;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap",
        TONE_CLASSES[tone]
      )}
    >
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, keyof typeof TONE_CLASSES> = {
  Pending: "amber",
  Confirmed: "blue",
  Shipped: "indigo",
  Processing: "indigo",
  Delivered: "emerald",
  Completed: "emerald",
  Cancelled: "rose",
  Present: "emerald",
  Absent: "rose",
  "Half Day": "amber",
  Leave: "blue",
  Ordered: "amber",
  Received: "emerald",
  Unpaid: "rose",
  Partial: "amber",
  Paid: "emerald",
  Active: "emerald",
  "On Leave": "amber",
  Inactive: "slate",
  Admin: "indigo",
  Manager: "blue",
  Staff: "slate",
  Sales: "blue",
  Purchase: "blue",
  Inventory: "amber",
  Production: "indigo",
  QC: "amber",
  Accounts: "emerald",
  Dispatch: "blue",
  "Super Stockist": "indigo",
  Distributor: "indigo",
  Draft: "slate",
  Sent: "blue",
  Approved: "emerald",
  Rejected: "rose",
  Converted: "emerald",
  Won: "emerald",
  Lost: "rose",
  Qualified: "blue",
  Contacted: "indigo",
  Proposal: "amber",
  Negotiation: "amber",
  New: "blue",
  MaterialRequested: "amber",
  MaterialIssued: "amber",
  ProductionStarted: "blue",
  InProgress: "indigo",
  QualityInspection: "amber",
  ProductionCompleted: "emerald",
  FinishedGoodsReceived: "emerald",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] || "slate"}>{status}</Badge>;
}

/* ---------------------------------- Table --------------------------------- */

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-full overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]" role="group" aria-label="Scrollable data table" tabIndex={0}>
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}

export function Th({
  children,
  className,
  colSpan,
}: {
  children?: React.ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <th
      colSpan={colSpan}
      className={cn(
        "text-left text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-400 px-4 py-3 border-b border-line whitespace-nowrap",
        className
      )}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className,
  colSpan,
}: {
  children?: React.ReactNode;
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={cn("px-4 py-3.5 border-b border-canvas align-middle", className)}
    >
      {children}
    </td>
  );
}

/* -------------------------------- Empty state ------------------------------ */

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center px-6">
      <div className="w-14 h-14 rounded-2xl bg-canvas flex items-center justify-center text-ink-400 mb-4">
        <PackageIcon />
      </div>
      <p className="font-bold text-ink-900">{title}</p>
      {description && (
        <p className="text-sm text-ink-500 mt-1 max-w-sm">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function PackageIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

/* ---------------------------------- Links ---------------------------------- */

export function NewButton({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={btnPrimary}>
      {children}
    </Link>
  );
}
