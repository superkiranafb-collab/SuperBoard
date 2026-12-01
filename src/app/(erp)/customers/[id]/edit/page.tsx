import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateCustomer } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import CustomerForm from "@/components/CustomerForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const { id } = await params;
  const [customer, salesmen, distributors, products] = await Promise.all([
    db.customer.findUnique({
      where: { id },
      include: { preferredProducts: { select: { id: true } } },
    }),
    db.employee.findMany({
      where: { status: "Active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, department: true },
    }),
    db.customer.findMany({
      where: { isDistributor: true, active: true, NOT: { id } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true },
    }),
  ]);
  if (!customer) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title={`Edit ${customer.name}`}
        subtitle={customer.customerCode ? `Customer ID ${customer.customerCode}` : "Customer details"}
        action={
          <Link href="/customers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to customers
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <CustomerForm
          action={updateCustomer}
          cancelHref="/customers"
          submitLabel="Save changes"
          salesmen={salesmen}
          distributors={distributors}
          products={products}
          values={{
            ...customer,
            preferredProductIds: customer.preferredProducts.map((p) => p.id),
          }}
        />
      </Card>
    </div>
  );
}
