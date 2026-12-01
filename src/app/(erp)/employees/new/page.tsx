import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { createEmployee } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import TeamForm from "@/components/TeamForm";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "employees")) redirect("/dashboard");

  const [distributors, superStockists] = await Promise.all([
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
  const partners = [
    ...superStockists.map((c) => ({ id: c.id, name: c.shopName || c.name, type: "super_stockist" as const })),
    ...distributors.map((c) => ({ id: c.id, name: c.shopName || c.name, type: "distributor" as const })),
  ];

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Add Team Member"
        subtitle="Sales team, admins, super stockists and distributors"
        action={
          <Link href="/employees" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to team
          </Link>
        }
      />
      <Card className="p-6 max-w-4xl">
        <TeamForm
          action={createEmployee}
          cancelHref="/employees"
          submitLabel="Add Member"
          partners={partners}
        />
      </Card>
    </div>
  );
}
