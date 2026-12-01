import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateProduct } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import ProductForm from "@/components/ProductForm";
import { resolveImageUrl } from "@/lib/resolve-image";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "inventory")) redirect("/dashboard");

  const { id } = await params;
  const [product, categories] = await Promise.all([
    db.product.findUnique({ where: { id } }),
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!product) notFound();
  const previewUrl = await resolveImageUrl(product.imageUrl);

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title={`Edit ${product.name}`}
        subtitle={`SKU ${product.sku}`}
        action={
          <Link href="/inventory" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to inventory
          </Link>
        }
      />
      <Card className="p-6 max-w-5xl">
        <ProductForm
          action={updateProduct}
          cancelHref="/inventory"
          submitLabel="Save changes"
          categories={categories}
          initialPreviewUrl={previewUrl}
          values={product}
        />
      </Card>
    </div>
  );
}
