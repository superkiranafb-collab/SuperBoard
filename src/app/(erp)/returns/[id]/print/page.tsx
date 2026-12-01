import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { btnSecondary } from "@/components/ui";
import PrintDoc from "@/components/PrintDoc";
import PrintButton from "@/components/PrintButton";
import { getCompany, customerAddressLines } from "@/lib/company";
import { formatCurrency } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ReturnPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const [ret, company] = await Promise.all([
    db.salesReturn.findUnique({
      where: { id },
      include: { customer: true, order: { select: { number: true } }, items: { include: { product: true } } },
    }),
    getCompany(),
  ]);
  if (!ret) notFound();

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <Link href={`/returns/${ret.id}`} className={btnSecondary}>
          <ArrowLeft size={16} /> Back
        </Link>
        <PrintButton label="Print return note" />
      </div>
      <PrintDoc
        title="Sales Return Note"
        number={ret.number}
        date={ret.date}
        status={ret.status}
        company={company}
        party={{ name: ret.customer.shopName || ret.customer.name, lines: customerAddressLines(ret.customer) }}
        rows={ret.items.map((it) => ({
          name: it.product.name,
          sku: it.product.sku,
          qty: it.qty,
          unit: it.product.unit,
          price: it.price,
          amount: it.total,
        }))}
        totals={[
          { label: "Subtotal", value: formatCurrency(ret.subtotal) },
          { label: "GST", value: formatCurrency(ret.tax) },
          { label: "Return value", value: formatCurrency(ret.total), strong: true },
        ]}
        notes={[
          ret.order ? `Against order ${ret.order.number}` : null,
          ret.reason ? `Reason: ${ret.reason}` : null,
          ret.notes,
        ].filter(Boolean).join("\n") || null}
        footerNote="Sales return note — goods received back into stock under the stated reason."
      />
    </div>
  );
}
