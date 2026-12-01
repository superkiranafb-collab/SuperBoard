import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { updateEmployee } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { EmployeeForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "employees")) redirect("/dashboard"); }
  const { id } = await params;
  const employee = await db.employee.findUnique({ where: { id } });
  if (!employee) notFound();

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title={`Edit ${employee.name}`}
        subtitle="Update employee details"
        action={
          <Link href="/employees" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to employees
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <EmployeeForm
          action={updateEmployee}
          values={employee}
          cancelHref="/employees"
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
