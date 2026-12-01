import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess } from "@/lib/permissions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import BomForm from "@/components/BomForm";

export const dynamic = "force-dynamic";

export default async function NewBomPage() {
  const session = await getSession();
  if (!session || !canAccess(session.role, "manufacturing")) redirect("/dashboard");

  const products = await db.product.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, sku: true, costPrice: true, salePrice: true },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Manufacturing"
        title="New bill of materials"
        subtitle="Define components, scrap allowance and conversion cost for a finished product"
        action={
          <Link href="/manufacturing/bom" className={btnSecondary}>
            <ArrowLeft size={16} /> BOMs
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <BomForm products={products} components={products} />
      </Card>
    </div>
  );
}
