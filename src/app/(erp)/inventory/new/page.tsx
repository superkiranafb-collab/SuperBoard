import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { createProduct } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import ProductForm from "@/components/ProductForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard");

  const categories = await db.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Add New Product"
        subtitle="Create a new item in your inventory"
        action={
          <Link href="/inventory" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to inventory
          </Link>
        }
      />
      <Card className="p-6 max-w-5xl">
        <ProductForm
          action={createProduct}
          cancelHref="/inventory"
          submitLabel="Add Product"
          categories={categories}
        />
      </Card>
    </div>
  );
}
