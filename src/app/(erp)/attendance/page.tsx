import Link from "next/link";
import {
  CalendarCheck2,
  Users,
  UserCheck,
  UserX,
  Clock3,
  Plane,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CalendarDays,
} from "lucide-react";
import { db } from "@/lib/db";
import { cn, formatNumber, initials } from "@/lib/utils";
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  Badge,
  TableWrap,
  Th,
  Td,
  btnPrimary,
  btnSecondary,
  inputClass,
} from "@/components/ui";
import CsvButton from "@/components/CsvButton";
import { saveAttendance, bulkMarkPresent } from "@/lib/actions";
import { canAccess } from "@/lib/permissions";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

function parseLocalDate(value: string) {
  return new Date(`${value}T00:00:00`);
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toDateInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function monthLabel(month: string) {
  const d = parseLocalDate(`${month}-01`);
  return d.toLocaleString("en-IN", { month: "long", year: "numeric" });
}

function shiftMonth(month: string, delta: number) {
  const d = parseLocalDate(`${month}-01`);
  d.setMonth(d.getMonth() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; month?: string }>;
}) {
  const _session = await getSession();
  if (!_session || !canAccess(_session.role, "attendance")) redirect("/dashboard");

  const { date: rawDate, month: rawMonth } = await searchParams;
  const today = toDateInput(new Date());
  const date = DATE_RE.test(rawDate || "") ? rawDate! : today;
  const month = MONTH_RE.test(rawMonth || "") ? rawMonth! : date.slice(0, 7);

  const dayDate = parseLocalDate(date);
  const monthStart = parseLocalDate(`${month}-01`);
  const monthEnd = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0, 23, 59, 59, 999);

  const [employees, dayRecords, monthRecords, monthCount] = await Promise.all([
    db.employee.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, department: true },
    }),
    db.attendance.findMany({ where: { date: dayDate } }),
    db.attendance.findMany({
      where: { date: { gte: monthStart, lte: monthEnd } },
      select: { employeeId: true, date: true, status: true, checkIn: true, checkOut: true, notes: true },
    }),
    db.attendance.count({ where: { date: { gte: monthStart, lte: monthEnd } } }),
  ]);

  const dayByEmployee = new Map(dayRecords.map((r) => [r.employeeId, r]));

  const counts = { Present: 0, Absent: 0, "Half Day": 0, Leave: 0 } as Record<string, number>;
  for (const r of dayRecords) if (counts[r.status] !== undefined) counts[r.status] += 1;
  const marked = dayRecords.length;
  const notMarked = Math.max(0, employees.length - marked);

  // Month summary per employee
  const summary = employees.map((e) => {
    const rows = monthRecords.filter((r) => r.employeeId === e.id);
    const p = rows.filter((r) => r.status === "Present").length;
    const a = rows.filter((r) => r.status === "Absent").length;
    const h = rows.filter((r) => r.status === "Half Day").length;
    const l = rows.filter((r) => r.status === "Leave").length;
    const markedDays = p + a + h + l;
    const pct = markedDays > 0 ? Math.round(((p + h * 0.5) / markedDays) * 100) : null;
    return { ...e, p, a, h, l, markedDays, pct };
  });

  const prevMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, +1);
  const dayLabel = dayDate.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const employeeName = new Map(employees.map((e) => [e.id, e.name]));
  const csvRows = monthRecords
    .slice()
    .sort((r1, r2) => r1.date.getTime() - r2.date.getTime())
    .map((r) => ({
      Date: toDateInput(r.date),
      Employee: employeeName.get(r.employeeId) || "—",
      Status: r.status,
      "Check In": r.checkIn || "",
      "Check Out": r.checkOut || "",
      Note: r.notes || "",
    }));

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Attendance"
        subtitle="Mark the daily register, track leave and monitor monthly attendance"
        action={
          <form action="/attendance" method="get" className="flex items-center gap-2">
            <input
              type="date"
              name="date"
              defaultValue={date}
              className={cn(inputClass, "w-40")}
              aria-label="Jump to date"
            />
            <button type="submit" className={btnSecondary}>
              <CalendarDays size={15} /> Go
            </button>
          </form>
        }
      />

      {/* ---------- Day stats ---------- */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Present" value={String(counts["Present"])} sub={`of ${employees.length} active`} icon={UserCheck} tone="green" />
        <StatCard label="Absent" value={String(counts["Absent"])} sub={notMarked > 0 ? `${notMarked} not marked` : "all marked"} icon={UserX} tone="rose" />
        <StatCard label="Half day" value={String(counts["Half Day"])} icon={Clock3} tone="amber" />
        <StatCard label="Leave" value={String(counts["Leave"])} icon={Plane} tone="blue" />
      </div>

      {/* ---------- Mark attendance ---------- */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3 border-b border-line">
          <div>
            <h2 className="font-bold text-ink-900">Mark attendance</h2>
            <p className="text-xs text-ink-500">{dayLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form action={bulkMarkPresent}>
              <input type="hidden" name="date" value={date} />
              <button type="submit" className={btnSecondary} title="Set every active member to Present for this date">
                <CheckCircle2 size={15} /> Mark all Present
              </button>
            </form>
            {date !== today && (
              <Link href={`/attendance?date=${today}&month=${today.slice(0, 7)}`} className={btnSecondary}>
                Today
              </Link>
            )}
          </div>
        </div>

        {employees.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-500">
            No active team members. Add members on the Team page first.
          </p>
        ) : (
          <form action={saveAttendance}>
            <input type="hidden" name="date" value={date} />
            <TableWrap>
              <thead>
                <tr>
                  <Th>Member</Th>
                  <Th>Status</Th>
                  <Th>Check In</Th>
                  <Th>Check Out</Th>
                  <Th>Note</Th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => {
                  const rec = dayByEmployee.get(e.id);
                  return (
                    <tr key={e.id} className="hover:bg-canvas/60 align-middle">
                      <Td>
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <span className="w-9 h-9 rounded-full bg-pastel-indigo text-pastel-indigo-ink text-xs font-extrabold flex items-center justify-center shrink-0">
                            {initials(e.name)}
                          </span>
                          <span>
                            <span className="block font-semibold text-ink-900 leading-tight">{e.name}</span>
                            <span className="block text-[11px] text-ink-500">
                              {e.role}
                              {e.department ? ` · ${e.department}` : ""}
                            </span>
                          </span>
                        </div>
                      </Td>
                      <Td>
                        <select
                          name={`status_${e.id}`}
                          defaultValue={rec?.status || "Unmarked"}
                          className={cn(inputClass, "w-32 py-2 text-[13px]")}
                          aria-label={`Status for ${e.name}`}
                        >
                          <option value="Unmarked">Unmarked</option>
                          <option value="Present">Present</option>
                          <option value="Absent">Absent</option>
                          <option value="Half Day">Half Day</option>
                          <option value="Leave">Leave</option>
                        </select>
                      </Td>
                      <Td>
                        <input
                          type="time"
                          name={`in_${e.id}`}
                          defaultValue={rec?.checkIn || ""}
                          className={cn(inputClass, "w-[7.5rem] py-2 text-[13px]")}
                          aria-label={`Check in for ${e.name}`}
                        />
                      </Td>
                      <Td>
                        <input
                          type="time"
                          name={`out_${e.id}`}
                          defaultValue={rec?.checkOut || ""}
                          className={cn(inputClass, "w-[7.5rem] py-2 text-[13px]")}
                          aria-label={`Check out for ${e.name}`}
                        />
                      </Td>
                      <Td>
                        <input
                          name={`note_${e.id}`}
                          defaultValue={rec?.notes || ""}
                          placeholder="Optional…"
                          className={cn(inputClass, "w-44 py-2 text-[13px]")}
                          maxLength={120}
                          aria-label={`Note for ${e.name}`}
                        />
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
            <div className="flex items-center justify-between gap-3 p-5 pt-4 border-t border-line">
              <p className="text-[11px] text-ink-500">
                Marked <span className="font-bold text-ink-900">{marked}</span> of {employees.length}
                {notMarked > 0 && <> · <span className="font-bold text-pastel-amber-ink">{notMarked} pending</span></>}
              </p>
              <button type="submit" className={btnPrimary}>
                <CalendarCheck2 size={15} /> Save attendance
              </button>
            </div>
          </form>
        )}
      </Card>

      {/* ---------- Monthly register ---------- */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3 border-b border-line">
          <div>
            <h2 className="font-bold text-ink-900">Monthly register</h2>
            <p className="text-xs text-ink-500">
              {monthLabel(month)} · {monthCount} record{monthCount === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/attendance?date=${date}&month=${prevMonth}`} className={btnSecondary} aria-label="Previous month">
              <ChevronLeft size={15} />
            </Link>
            <span className="text-sm font-bold text-ink-900 min-w-28 text-center">{monthLabel(month)}</span>
            <Link href={`/attendance?date=${date}&month=${nextMonth}`} className={btnSecondary} aria-label="Next month">
              <ChevronRight size={15} />
            </Link>
            <CsvButton filename={`attendance-${month}.csv`} rows={csvRows} />
          </div>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <Th>Member</Th>
              <Th>Present</Th>
              <Th>Absent</Th>
              <Th>Half</Th>
              <Th>Leave</Th>
              <Th>Marked</Th>
              <Th className="text-right">Attendance %</Th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={s.id} className="hover:bg-canvas/60">
                <Td>
                  <span className="font-semibold text-ink-900">{s.name}</span>
                  <span className="block text-[11px] text-ink-500">{s.role}</span>
                </Td>
                <Td><StatusBadge status="Present" />&nbsp;{formatNumber(s.p)}</Td>
                <Td><StatusBadge status="Absent" />&nbsp;{formatNumber(s.a)}</Td>
                <Td><StatusBadge status="Half Day" />&nbsp;{formatNumber(s.h)}</Td>
                <Td><StatusBadge status="Leave" />&nbsp;{formatNumber(s.l)}</Td>
                <Td className="font-semibold">{formatNumber(s.markedDays)}</Td>
                <Td className="text-right">
                  {s.pct === null ? (
                    <span className="text-ink-400 text-xs">no records</span>
                  ) : (
                    <Badge tone={s.pct >= 90 ? "emerald" : s.pct >= 70 ? "amber" : "rose"}>{s.pct}%</Badge>
                  )}
                </Td>
              </tr>
            ))}
            {summary.length === 0 && (
              <tr>
                <Td colSpan={7} className="text-center text-ink-500 py-8">
                  No active team members yet.
                </Td>
              </tr>
            )}
          </tbody>
        </TableWrap>
      </Card>

      <p className="mt-6 text-center text-[11px] text-ink-400 flex items-center justify-center gap-2">
        <Users size={12} /> Attendance is stored per day per member; re-saving the register overwrites that day. Exports cover the selected month.
      </p>
    </div>
  );
}
