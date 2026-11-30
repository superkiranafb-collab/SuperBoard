import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import ErpShell from "@/components/ErpShell";

export const dynamic = "force-dynamic";

export default async function ErpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSession();
  if (!user) redirect("/login");

  const [pendingOrders, activeStaff, companySetting, users] = await Promise.all([
    db.order.count({ where: { status: "Pending" } }),
    db.employee.count({ where: { status: "Active" } }),
    db.setting.findUnique({ where: { key: "company_name" } }),
    db.user.findMany({ select: { name: true }, orderBy: { createdAt: "asc" } }),
  ]);

  const companyName = companySetting?.value?.trim() || "TajNova Group";
  const dateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <ErpShell
      user={user}
      companyName={companyName}
      pendingOrders={pendingOrders}
      activeStaff={activeStaff}
      directoryUsers={users}
      userCount={users.length}
      dateLabel={dateLabel}
    >
      {children}
    </ErpShell>
  );
}
