import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createEmployee } from "@/lib/actions";
import { PageHeader, Card, btnSecondary } from "@/components/ui";
import { EmployeeForm } from "@/components/forms";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "employees")) redirect("/dashboard");
  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Add employee"
        subtitle="Add a new team member to HR records"
        action={
          <Link href="/employees" className={btnSecondary}>
            <ArrowLeft size={16} /> Back to employees
          </Link>
        }
      />
      <Card className="p-6 max-w-3xl">
        <EmployeeForm action={createEmployee} cancelHref="/employees" submitLabel="Save employee" />
      </Card>
    </div>
  );
}
