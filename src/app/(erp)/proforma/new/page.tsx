import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import SalesDocForm from "@/components/SalesDocForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewProformaPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const [customers, products] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, shopName: true, name: true } }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, salePrice: true, unit: true } }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Orders"
        title="Add Proforma"
        subtitle="Proforma invoice — quote commercials before the order is confirmed"
        action={
          <Link href="/proforma" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to proformas
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <SalesDocForm
          mode="proforma"
          customers={customers.map((c) => ({ id: c.id, name: c.shopName || c.name }))}
          products={products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, price: p.salePrice, unit: p.unit }))}
        />
      </Card>
    </div>
  );
}
