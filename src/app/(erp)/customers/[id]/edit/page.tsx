import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateCustomer } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { PartyForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard"); }
  const { id } = await params;
  const customer = await db.customer.findUnique({ where: { id } });
  if (!customer) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title={`Edit ${customer.name}`}
        subtitle="Update customer details"
        action={
          <Link href="/customers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to customers
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <PartyForm
          action={updateCustomer}
          values={customer}
          cancelHref="/customers"
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
