import {purchaseLine,purchaseMoney} from "@/lib/golden-grain/purchase-math";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { btnSecondary } from "@/components/ui";
import PrintButton from "@/components/PrintButton";
import PurchaseBillDoc from "@/components/PurchaseBillDoc";
import { getCompany } from "@/lib/company";
import { formatCurrency, formatDate } from "@/lib/utils";
import { canAccess } from "@/lib/permissions";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PurchasePrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard");

  const { id } = await params;
  const [po, company] = await Promise.all([
    db.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    }),
    getCompany(),
  ]);
  if (!po) notFound();

  const items = po.items.map((it) => {
    const base = it.qty * it.price;
    const disc = (base * Math.min(100, Math.max(0, it.discountPct))) / 100;
    const taxable = base - disc;
    return {
      name: it.product.name,
      sku: it.product.sku,
      unit: it.unit || it.product.unit,
      qty: it.qty,
      freeQty: it.freeQty,
      batchNo: it.batchNo,
      mfgDate: it.mfgDate,
      expDate: it.expDate,
      price: it.price,
      discountPct: it.discountPct,
      taxLabel: it.taxLabel,
      taxPct: it.taxPct,
      cessPct: it.cessPct,
      amount: it.total,
    };
  });
  const subtotal = purchaseMoney(po.items.reduce((s,it)=>s+purchaseLine(it.qty,it.price,it.discountPct,it.taxPct,it.cessPct).taxable,0));

  const supplierLines = [
    po.supplier.address ? `${po.supplier.address}${po.supplier.city ? `, ${po.supplier.city}` : ""}` : po.supplier.city || undefined,
    po.supplier.phone ? `Phone: ${po.supplier.phone}` : undefined,
    po.supplier.gstin ? `GSTIN: ${po.supplier.gstin}` : undefined,
  ].filter(Boolean) as string[];

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <Link href={`/purchases/${po.id}`} className={btnSecondary}>
          <ArrowLeft size={16} /> Back to bill
        </Link>
        <PrintButton label="Print purchase bill" />
      </div>
      <PurchaseBillDoc
        number={po.number}
        date={po.date}
        billDate={po.billDate}
        status={po.status}
        company={company}
        supplier={{ name: po.supplier.name, lines: supplierLines }}
        transport={{
          transportName: po.transportName,
          vehicleNo: po.vehicleNo,
          deliveryDate: po.deliveryDate,
          deliveryLocation: po.deliveryLocation,
          ewayBillNo: po.ewayBillNo,
        }}
        items={items}
        totals={[
          { label: "Taxable value", value: formatCurrency(subtotal) },
          { label: "GST (tax)", value: formatCurrency(po.taxTotal) },
          { label: "Cess", value: formatCurrency(po.cessTotal) },
          ...(po.discountAmt > 0 ? [{ label: `Discount (${po.discountPct}%)`, value: `−${formatCurrency(po.discountAmt)}` }] : []),
          { label: "Round off", value: `${po.roundOff >= 0 ? "+" : "−"}${formatCurrency(Math.abs(po.roundOff))}` },
          { label: "Total", value: formatCurrency(po.total), strong: true },
        ]}
        reverseCharge={po.reverseCharge}
        termsTitle={po.termsTitle}
        terms={po.terms}
        paymentType={po.paymentType}
        referenceNo={po.referenceNo}
        copies={po.copies}
        notes={po.notes}
      />
    </div>
  );
}
