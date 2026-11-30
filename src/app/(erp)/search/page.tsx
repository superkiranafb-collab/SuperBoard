import Link from "next/link";
import {
  Search,
  Package,
  ShoppingCart,
  Truck,
  Users,
  Building2,
  Briefcase,
  Receipt,
  ArrowRight,
} from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import { PageHeader, Card, StatusBadge, Badge, EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = (q || "").trim();
  const like = { contains: query, mode: "insensitive" as const };

  const find = query.length >= 2;
  const results = find
    ? await Promise.all([
          db.product.findMany({
            where: { OR: [{ name: like }, { sku: like }] },
            take: 6,
            orderBy: { name: "asc" },
          }),
          db.order.findMany({
            where: { number: like },
            take: 6,
            orderBy: { date: "desc" },
            include: { customer: true },
          }),
          db.purchaseOrder.findMany({
            where: { number: like },
            take: 6,
            orderBy: { date: "desc" },
            include: { supplier: true },
          }),
          db.customer.findMany({
            where: { OR: [{ name: like }, { phone: like }, { email: like }] },
            take: 6,
            orderBy: { name: "asc" },
          }),
          db.supplier.findMany({
            where: { OR: [{ name: like }, { phone: like }] },
            take: 6,
            orderBy: { name: "asc" },
          }),
          db.employee.findMany({
            where: { OR: [{ name: like }, { department: like }, { role: like }] },
            take: 6,
            orderBy: { name: "asc" },
          }),
          db.invoice.findMany({
            where: { number: like },
            take: 6,
            orderBy: { createdAt: "desc" },
          }),
        ])
    : null;

  const products = results?.[0] ?? [];
  const orders = results?.[1] ?? [];
  const purchases = results?.[2] ?? [];
  const customers = results?.[3] ?? [];
  const suppliers = results?.[4] ?? [];
  const employees = results?.[5] ?? [];
  const invoices = results?.[6] ?? [];

  const total =
    products.length + orders.length + purchases.length + customers.length +
    suppliers.length + employees.length + invoices.length;

  const Section = ({
    icon: Icon,
    title,
    count,
    children,
  }: {
    icon: typeof Search;
    title: string;
    count: number;
    children: React.ReactNode;
  }) => (
    <Card className="p-5">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center text-ink-500">
          <Icon size={16} />
        </span>
        <h2 className="text-sm font-extrabold text-ink-900">{title}</h2>
        <Badge tone="slate">{count}</Badge>
      </div>
      <ul className="divide-y divide-canvas">{children}</ul>
    </Card>
  );

  const Row = ({
    href,
    primary,
    secondary,
    right,
  }: {
    href: string;
    primary: string;
    secondary?: string;
    right?: React.ReactNode;
  }) => (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 py-3 hover:bg-canvas/50 rounded-xl px-2 -mx-2 transition group"
      >
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink-900 truncate">
            {primary}
          </span>
          {secondary && (
            <span className="block text-[11px] text-ink-500 truncate">{secondary}</span>
          )}
        </span>
        <span className="ml-auto flex items-center gap-2 shrink-0">
          {right}
          <ArrowRight
            size={14}
            className="text-ink-400 opacity-0 group-hover:opacity-100 transition"
          />
        </span>
      </Link>
    </li>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Search"
        title={query ? `Results for “${query}”` : "Search"}
        subtitle={
          query
            ? `${total} match${total === 1 ? "" : "es"} across products, orders, people and documents`
            : "Type at least 2 characters in the top bar to search"
        }
      />

      {query && total === 0 && (
        <Card>
          <EmptyState
            title="No matches found"
            description={`Nothing in the workspace matches “${query}”. Try a different name, SKU or document number.`}
          />
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {products.length > 0 && (
          <Section icon={Package} title="Products" count={products.length}>
            {products.map((p) => (
              <Row
                key={p.id}
                href={`/inventory/${p.id}/edit`}
                primary={p.name}
                secondary={`${p.sku} · ${p.stock} in stock`}
                right={<span className="text-xs font-bold text-ink-900">{formatCurrency(p.salePrice)}</span>}
              />
            ))}
          </Section>
        )}

        {orders.length > 0 && (
          <Section icon={ShoppingCart} title="Sales orders" count={orders.length}>
            {orders.map((o) => (
              <Row
                key={o.id}
                href={`/sales/${o.id}`}
                primary={o.number}
                secondary={`${o.customer.name} · ${formatDate(o.date)}`}
                right={
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-bold">{formatCurrency(o.total)}</span>
                    <StatusBadge status={o.status} />
                  </span>
                }
              />
            ))}
          </Section>
        )}

        {purchases.length > 0 && (
          <Section icon={Truck} title="Purchase orders" count={purchases.length}>
            {purchases.map((p) => (
              <Row
                key={p.id}
                href="/purchases"
                primary={p.number}
                secondary={`${p.supplier.name} · ${formatDate(p.date)}`}
                right={
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-bold">{formatCurrency(p.total)}</span>
                    <StatusBadge status={p.status} />
                  </span>
                }
              />
            ))}
          </Section>
        )}

        {customers.length > 0 && (
          <Section icon={Users} title="Customers" count={customers.length}>
            {customers.map((c) => (
              <Row
                key={c.id}
                href={`/customers/${c.id}/edit`}
                primary={c.name}
                secondary={[c.phone, c.city].filter(Boolean).join(" · ")}
              />
            ))}
          </Section>
        )}

        {suppliers.length > 0 && (
          <Section icon={Building2} title="Suppliers" count={suppliers.length}>
            {suppliers.map((s) => (
              <Row
                key={s.id}
                href={`/suppliers/${s.id}/edit`}
                primary={s.name}
                secondary={[s.phone, s.city].filter(Boolean).join(" · ")}
              />
            ))}
          </Section>
        )}

        {employees.length > 0 && (
          <Section icon={Briefcase} title="Team" count={employees.length}>
            {employees.map((e) => (
              <Row
                key={e.id}
                href={`/employees/${e.id}/edit`}
                primary={e.name}
                secondary={`${e.department} · ${e.role}`}
                right={<StatusBadge status={e.status} />}
              />
            ))}
          </Section>
        )}

        {invoices.length > 0 && (
          <Section icon={Receipt} title="Invoices" count={invoices.length}>
            {invoices.map((inv) => (
              <Row
                key={inv.id}
                href="/finance"
                primary={inv.number}
                secondary={`Due ${formatDate(inv.dueDate)}`}
                right={
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-bold">{formatCurrency(inv.amount)}</span>
                    <StatusBadge status={inv.status} />
                  </span>
                }
              />
            ))}
          </Section>
        )}
      </div>
    </div>
  );
}
