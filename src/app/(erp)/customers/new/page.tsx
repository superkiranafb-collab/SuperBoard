import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createCustomer } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewCustomerPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");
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
