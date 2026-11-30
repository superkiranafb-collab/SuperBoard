import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createSupplier } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";

export const dynamic = "force-dynamic";

export default function NewSupplierPage() {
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
