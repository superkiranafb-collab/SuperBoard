import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { btnSecondary } from "@/components/ui";
import PrintDoc from "@/components/PrintDoc";
import PrintButton from "@/components/PrintButton";
import { getCompany, customerAddressLines } from "@/lib/company";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ChallanPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const [c, company] = await Promise.all([
    db.deliveryChallan.findUnique({
      where: { id },
      include: {
        customer: true,
        order: { select: { number: true } },
        items: { include: { product: true } },
      },
    }),
    getCompany(),
  ]);
  if (!c) notFound();

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <Link href={`/challans/${c.id}`} className={btnSecondary}>
          <ArrowLeft size={16} /> Back
        </Link>
        <PrintButton label="Print challan" />
      </div>
      <PrintDoc
        title="Delivery Challan"
        number={c.number}
        date={c.date}
        status={c.status}
        company={company}
        party={{ name: c.customer.shopName || c.customer.name, lines: customerAddressLines(c.customer) }}
        showPrices={false}
        rows={c.items.map((it) => ({
          name: it.product.name,
          sku: it.product.sku,
          qty: it.qty,
          unit: it.unit || it.product.unit,
        }))}
        notes={[
          c.order ? `Against order ${c.order.number}` : null,
          c.carrier ? `Transporter: ${c.carrier}${c.vehicleNo ? ` · Vehicle ${c.vehicleNo}` : ""}${c.driverName ? ` · Driver ${c.driverName}` : ""}` : null,
          c.notes,
        ].filter(Boolean).join("\n") || null}
        footerNote="Delivery challan — received goods in good order and condition, unless noted otherwise at the time of delivery."
      />
    </div>
  );
}
