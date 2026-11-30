import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createCustomer } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";

export const dynamic = "force-dynamic";

export default function NewCustomerPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Add customer"
        subtitle="Customer details for sales orders and invoices"
        action={
          <Link href="/customers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to customers
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <PartyForm action={createCustomer} cancelHref="/customers" submitLabel="Save customer" />
      </Card>
    </div>
  );
}
