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

export default async function ProformaPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const [pf, company] = await Promise.all([
    db.proformaInvoice.findUnique({
      where: { id },
      include: { customer: true, items: { include: { product: true } } },
    }),
    getCompany(),
  ]);
  if (!pf) notFound();

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <Link href={`/proforma/${pf.id}`} className={btnSecondary}>
          <ArrowLeft size={16} /> Back
        </Link>
        <PrintButton label="Print proforma" />
      </div>
      <PrintDoc
        title="Proforma Invoice"
        number={pf.number}
        date={pf.date}
        status={pf.status}
        company={company}
        party={{ name: pf.customer.shopName || pf.customer.name, lines: customerAddressLines(pf.customer) }}
        rows={pf.items.map((it) => ({
          name: it.product.name,
          sku: it.product.sku,
          qty: it.qty,
          unit: it.product.unit,
          price: it.price,
          amount: it.total,
        }))}
        totals={[
          { label: "Subtotal", value: formatCurrency(pf.subtotal) },
          { label: "Discount", value: `−${formatCurrency(pf.discount)}` },
          { label: "GST", value: formatCurrency(pf.tax) },
          { label: "Grand total", value: formatCurrency(pf.total), strong: true },
        ]}
        notes={[pf.terms ? `Terms: ${pf.terms}` : null, pf.notes].filter(Boolean).join("\n") || null}
        footerNote={`Proforma invoice — not a tax invoice. Prices valid until${
          pf.validUntil ? ` ${formatDate(pf.validUntil)}.` : " further notice."
        } Computer-generated document.`}
      />
    </div>
  );
}
