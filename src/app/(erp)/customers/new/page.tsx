import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { createCustomer } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import CustomerForm from "@/components/CustomerForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewCustomerPage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "sales")) redirect("/dashboard");

  const [salesmen, distributors, products, customerCount] = await Promise.all([
    db.employee.findMany({
      where: { status: "Active" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, department: true },
    }),
    db.customer.findMany({
      where: { isDistributor: true, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.product.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, sku: true },
    }),
    db.customer.count(),
  ]);
  const nextCode = `CUS${String(customerCount + 1).padStart(8, "0")}`;

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Add customer"
        subtitle="Retail outlet details for sales orders and beat planning"
        action={
          <Link href="/customers" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to customers
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <CustomerForm
          action={createCustomer}
          cancelHref="/customers"
          submitLabel="Add Customer"
          nextCode={nextCode}
          salesmen={salesmen}
          distributors={distributors}
          products={products}
        />
      </Card>
    </div>
  );
}
