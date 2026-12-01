import Link from "next/link";
import { Plus, Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { formatCurrency, formatDate, initials } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatusBadge,
  Badge,
  TableWrap,
  Th,
  Td,
  EmptyState,
  NewButton,
} from "@/components/ui";
import DeleteButton from "@/components/DeleteButton";
import { deleteEmployee } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function EmployeesPage() {
  { const _session = await getSession(); if (!_session || !canAccess(_session.role, "employees")) redirect("/dashboard"); }
  const employees = await db.employee.findMany({ orderBy: { name: "asc" } });
  const active = employees.filter((e) => e.status === "Active");
  const payroll = active.reduce((s, e) => s + e.salary, 0);

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Employees"
        subtitle={`${employees.length} employees · ${active.length} active · monthly payroll ${formatCurrency(payroll)}`}
        action={
          <NewButton href="/employees/new">
            <Plus size={16} /> Add employee
          </NewButton>
        }
      />

      <Card>
        <TableWrap>
          <thead>
            <tr>
              <Th>Employee</Th>
              <Th>Department</Th>
              <Th>Role</Th>
              <Th>Salary</Th>
              <Th>Joined</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => (
              <tr key={e.id} className="hover:bg-canvas/60">
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-pastel-indigo text-pastel-indigo-ink text-xs font-extrabold flex items-center justify-center shrink-0">
                      {initials(e.name)}
                    </span>
                    <span>
                      <span className="block font-semibold text-ink-900">{e.name}</span>
                      <span className="block text-xs text-ink-500">
                        {e.email || ""} {e.phone ? `· ${e.phone}` : ""}
                      </span>
                    </span>
                  </div>
                </Td>
                <Td>
                  <Badge tone="indigo">{e.department}</Badge>
                </Td>
                <Td>{e.role}</Td>
                <Td className="font-semibold">{formatCurrency(e.salary)}/mo</Td>
                <Td className="text-ink-500">{formatDate(e.joinDate)}</Td>
                <Td>
                  <StatusBadge status={e.status} />
                </Td>
                <Td>
                  <div className="flex items-center justify-end gap-1.5">
                    <Link
                      href={`/employees/${e.id}/edit`}
                      className="w-8 h-8 rounded-lg bg-canvas hover:bg-slate-200 flex items-center justify-center text-ink-600"
                      title="Edit"
                    >
                      <Pencil size={14} />
                    </Link>
                    <DeleteButton action={deleteEmployee} id={e.id} label="Delete employee" />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {employees.length === 0 && (
          <EmptyState
            title="No employees yet"
            description="Add your team members to manage HR records."
            action={
              <NewButton href="/employees/new">
                <Plus size={16} /> Add employee
              </NewButton>
            }
          />
        )}
      </Card>
    </div>
  );
}
