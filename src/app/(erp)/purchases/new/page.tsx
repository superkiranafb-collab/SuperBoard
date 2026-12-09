import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import PurchaseBillForm from "@/components/PurchaseBillForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard");

  const [suppliers, products] = await Promise.all([
    db.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } }),
    db.product.findMany({
      where:{active:true},
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true, unit: true, costPrice: true, gstRate:true },
    }),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Procurement"
        title="Add Purchase"
        subtitle="GST purchase bill — batch, expiry, cess, reverse charge, transport and payment terms"
        action={
          <Link href="/purchases" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to purchases
          </Link>
        }
      />
      <Card className="p-4 sm:p-6">
        <PurchaseBillForm suppliers={suppliers} products={products} />
      </Card>
    </div>
  );
}
