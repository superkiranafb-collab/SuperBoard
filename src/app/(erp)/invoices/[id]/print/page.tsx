import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { btnSecondary } from "@/components/ui";
import PrintDoc from "@/components/PrintDoc";
import PrintButton from "@/components/PrintButton";
import { getCompany, customerAddressLines } from "@/lib/company";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function InvoicePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const [inv, company] = await Promise.all([
    db.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        order: { include: { items: { include: { product: true } } } },
        payments: { orderBy: { date: "asc" } },
      },
    }),
    getCompany(),
  ]);
  if (!inv) notFound();

  const showPrices = !!inv.order;
  const rows = inv.order
    ? inv.order.items.map((it) => ({
        name: it.product.name,
        sku: it.product.sku,
        qty: it.qty,
        unit: it.product.unit,
        price: it.price,
        amount: it.total,
      }))
    : [{ name: "Services / miscellaneous charges", qty: 1, unit: "lot", price: inv.amount, amount: inv.amount }];

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <Link href={`/invoices/${inv.id}`} className={btnSecondary}>
          <ArrowLeft size={16} /> Back
        </Link>
        <PrintButton label="Print invoice" />
      </div>
      <PrintDoc
        title="Tax Invoice"
        number={inv.number}
        date={inv.createdAt}
        status={inv.status}
        company={company}
        party={{ name: inv.customer.shopName || inv.customer.name, lines: customerAddressLines(inv.customer) }}
        rows={rows}
        showPrices={showPrices}
        totals={[
          { label: "Invoice amount", value: formatCurrency(inv.amount) },
          { label: "Paid", value: `−${formatCurrency(inv.paidAmount)}` },
          { label: "Balance due", value: formatCurrency(inv.amount - inv.paidAmount), strong: true },
        ]}
        notes={`Due date: ${formatDate(inv.dueDate)}${inv.payments.length ? ` · Payments: ${inv.payments.map((p) => `${p.number} ${formatCurrency(p.amount)}`).join(", ")}` : ""}`}
        footerNote="Computer-generated invoice. Goods once sold will only be taken back as per the sales return policy."
      />
    </div>
  );
}
