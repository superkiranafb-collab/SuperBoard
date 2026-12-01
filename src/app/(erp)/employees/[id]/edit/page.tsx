import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateEmployee } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import TeamForm from "@/components/TeamForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "employees")) redirect("/dashboard");

  const { id } = await params;
  const [employee, distributors, superStockists] = await Promise.all([
    db.employee.findUnique({ where: { id } }),
    db.customer.findMany({
      where: { isDistributor: true, active: true },
      orderBy: { name: "asc" },
      select: { id: true, shopName: true, name: true },
    }),
    db.customer.findMany({
      where: { isSuperStockist: true, active: true },
      orderBy: { name: "asc" },
      select: { id: true, shopName: true, name: true },
    }),
  ]);
  if (!employee) notFound();

  const partners = [
    ...superStockists.map((c) => ({ id: c.id, name: c.shopName || c.name, type: "super_stockist" as const })),
    ...distributors.map((c) => ({ id: c.id, name: c.shopName || c.name, type: "distributor" as const })),
  ];

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title={`Edit ${employee.name}`}
        subtitle={`${employee.role}${employee.territory ? ` · ${employee.territory}` : ""}`}
        action={
          <Link href="/employees" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to team
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <TeamForm
          action={updateEmployee}
          cancelHref="/employees"
          submitLabel="Save changes"
          partners={partners}
          values={employee}
        />
      </Card>
    </div>
  );
}
