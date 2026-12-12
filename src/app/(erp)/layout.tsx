import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import ErpShell from "@/components/ErpShell";
import { indiaDateKey } from "@/lib/attendance-reminders";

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
    db.user.findMany({ select: { id: true, name: true, avatar: true }, orderBy: { createdAt: "asc" } }),
  ]);

  const companyName = (companySetting?.value?.trim() || "SuperGate").replace(/tajnova/ig, "SuperGate");
  const currentUser = await db.user.findUnique({ where: { id: user.id }, select: { name: true, avatar: true, active: true } });
  if (!currentUser?.active) redirect("/login");
  const dateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const attendanceDateKey = indiaDateKey();
  const attendanceDate = new Date(`${attendanceDateKey}T00:00:00`);
  const [attendanceEmployees, matchingEmployees] = await Promise.all([
    db.employee.findMany({ where: { active: true }, select: { id: true } }),
    db.employee.findMany({
      where: { email: { equals: user.email, mode: "insensitive" }, active: true, status: "Active" },
      select: { id: true },
      take: 2,
    }),
  ]);
  const markedAttendance = attendanceEmployees.length
    ? await db.attendance.findMany({
        where: { employeeId: { in: attendanceEmployees.map((employee) => employee.id) }, date: attendanceDate },
        select: { employeeId: true },
      })
    : [];
  const personalEmployee = matchingEmployees.length === 1 ? matchingEmployees[0] : null;
  const personalRecord = personalEmployee
    ? await db.attendance.findUnique({
        where: { employeeId_date: { employeeId: personalEmployee.id, date: attendanceDate } },
        select: { id: true },
      })
    : null;
  const isAttendanceManager = user.role === "Admin" || user.role === "Manager";
  const teamAttendanceUnmarked = Math.max(0, attendanceEmployees.length - new Set(markedAttendance.map((record) => record.employeeId)).size);

  return (
    <ErpShell
      user={{ ...user, name: currentUser.name, avatar: currentUser.avatar }}
      companyName={companyName}
      pendingOrders={pendingOrders}
      activeStaff={activeStaff}
      directoryUsers={users}
      userCount={users.length}
      dateLabel={dateLabel}
      attendanceTodayKey={attendanceDateKey}
      teamAttendancePending={isAttendanceManager && teamAttendanceUnmarked > 0}
      teamAttendanceUnmarked={teamAttendanceUnmarked}
      personalAttendancePending={Boolean(personalEmployee && !personalRecord)}
    >
      {children}
    </ErpShell>
  );
}
