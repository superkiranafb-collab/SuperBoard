"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Clock3, Users } from "lucide-react";
import { markOwnAttendancePresent } from "@/lib/actions";
import { ATTENDANCE_TIME_ZONE } from "@/lib/attendance-reminders";

function getIndiaClock() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ATTENDANCE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    dateKey: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute),
    seconds: Number(values.second),
  };
}

export default function AttendanceReminder({
  todayKey,
  teamPending,
  teamUnmarked,
  personalPending,
}: {
  todayKey: string;
  teamPending: boolean;
  teamUnmarked: number;
  personalPending: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const checkTime = () => {
      const clock = getIndiaClock();
      if (clock.dateKey !== todayKey) {
        setOpen(false);
        setOpen(false);
        router.refresh();
        timers.push(setTimeout(checkTime, 60_000));
        return;
      }

      if (teamPending || personalPending) {
        const reminderMinute = 9 * 60 + 30;
        if (clock.minutes >= reminderMinute) {
          setOpen(true);
        } else {
          const delay = (reminderMinute - clock.minutes) * 60_000 - clock.seconds * 1_000;
          timers.push(setTimeout(() => setOpen(true), Math.max(0, delay)));
        }
      } else {
        setOpen(false);
      }

      // Refresh at the next India-local day so yesterday's completed state never
      // suppresses tomorrow's reminder while the app stays open overnight.
      const untilMidnight = (24 * 60 - clock.minutes) * 60_000 - clock.seconds * 1_000;
      timers.push(setTimeout(() => router.refresh(), Math.max(1_000, untilMidnight)));
    };

    checkTime();
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [personalPending, router, teamPending, todayKey]);

  if (!open || (!teamPending && !personalPending)) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink-950/50 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-reminder-title"
        className="w-full max-w-lg rounded-3xl border border-line bg-white p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-pastel-amber text-pastel-amber-ink">
            <Clock3 size={22} />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-500">Daily reminder · 9:30 AM IST</p>
            <h2 id="attendance-reminder-title" className="mt-1 text-xl font-extrabold text-ink-950">
              Please record today&apos;s attendance
            </h2>
            <p className="mt-1 text-sm leading-6 text-ink-600">
              This reminder stays until today&apos;s attendance is on record.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {personalPending && (
            <div className="rounded-2xl border border-line bg-canvas/70 p-4">
              <div className="flex items-start gap-3">
                <CalendarCheck2 size={18} className="mt-0.5 shrink-0 text-brand-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink-900">Your attendance is not marked</p>
                  <p className="mt-1 text-sm text-ink-600">Mark yourself present and record your check-in time.</p>
                  <form action={markOwnAttendancePresent} className="mt-3">
                    <button type="submit" className="min-h-11 rounded-xl bg-brand-black px-4 py-2.5 text-sm font-bold text-white hover:bg-ink-800">
                      Mark my attendance
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {teamPending && (
            <div className="rounded-2xl border border-line bg-canvas/70 p-4">
              <div className="flex items-start gap-3">
                <Users size={18} className="mt-0.5 shrink-0 text-brand-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink-900">Team attendance needs attention</p>
                  <p className="mt-1 text-sm text-ink-600">
                    {teamUnmarked} {teamUnmarked === 1 ? "team member has" : "team members have"} no attendance status for today.
                  </p>
                  <Link href="/attendance" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-black px-4 py-2.5 text-sm font-bold text-white hover:bg-ink-800">
                    Open attendance register
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
