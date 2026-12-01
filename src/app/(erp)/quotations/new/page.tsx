import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import QuotationForm from "@/components/QuotationForm";

export const dynamic = "force-dynamic";

export default async function NewQuotationPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "quotations")) redirect("/dashboard");

  const [customers, products] = await Promise.all([
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true, salePrice: true },
    }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Sales"
        title="New quotation"
        subtitle="Proposal for a customer — convert to a sales order once approved"
        action={
          <Link href="/quotations" className={btnSecondary}>
            <ArrowLeft size={16} /> Back
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <QuotationForm
          customers={customers}
          products={products.map((p) => ({ ...p, price: p.salePrice }))}
        />
      </Card>
    </div>
  );
}
