import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateSupplier } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard"); }
  const { id } = await params;
  const supplier = await db.supplier.findUnique({ where: { id } });
  if (!supplier) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title={`Edit ${supplier.name}`}
        subtitle="Update supplier details"
        action={
          <Link href="/suppliers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to suppliers
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <PartyForm
          action={updateSupplier}
          values={supplier}
          cancelHref="/suppliers"
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
