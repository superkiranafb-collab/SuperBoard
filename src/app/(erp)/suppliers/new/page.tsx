import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createSupplier } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewSupplierPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "purchases")) redirect("/dashboard");
  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Add supplier"
        subtitle="Supplier details for purchase orders"
        action={
          <Link href="/suppliers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to suppliers
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <PartyForm action={createSupplier} cancelHref="/suppliers" submitLabel="Save supplier" />
      </Card>
    </div>
  );
}
