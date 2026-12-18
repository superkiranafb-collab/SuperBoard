"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Clock3, Users } from "lucide-react";
import { markOwnAttendancePresent } from "@/lib/actions";
import { ATTENDANCE_TIME_ZONE } from "@/lib/attendance-reminders";

type MarkAttendanceState = { ok: boolean; error?: string };
const INITIAL_MARK_STATE: MarkAttendanceState = { ok: false };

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
  const [deferred, setDeferred] = useState(false);
  const [markState, markAction, markPending] = useActionState(markOwnAttendancePresent, INITIAL_MARK_STATE);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const deferKey = `attendance-reminder-deferred:${todayKey}`;
    const checkTime = () => {
      const clock = getIndiaClock();
      if (clock.dateKey !== todayKey) {
        setOpen(false);
        setDeferred(false);
        window.sessionStorage.removeItem(deferKey);
        router.refresh();
        timers.push(setTimeout(checkTime, 60_000));
        return;
      }

      const pending = teamPending || personalPending;
      const isDeferred = window.sessionStorage.getItem(deferKey) === "1";
      setDeferred(isDeferred && teamPending);
      if (!pending) {
        setOpen(false);
        setDeferred(false);
        window.sessionStorage.removeItem(deferKey);
      } else if (clock.minutes >= 9 * 60 + 30 && !isDeferred) {
        setOpen(true);
      } else {
        setOpen(false);
      }

      const untilMidnight = (24 * 60 - clock.minutes) * 60_000 - clock.seconds * 1_000;
      timers.push(setTimeout(() => router.refresh(), Math.max(1_000, untilMidnight)));
      if (clock.minutes < 9 * 60 + 30 && pending) {
        const untilReminder = (9 * 60 + 30 - clock.minutes) * 60_000 - clock.seconds * 1_000;
        timers.push(setTimeout(checkTime, Math.max(1_000, untilReminder)));
      }
    };

    checkTime();
    return () => timers.forEach(clearTimeout);
  }, [personalPending, router, teamPending, todayKey]);

  useEffect(() => {
    if (markState.ok) router.refresh();
  }, [markState, router]);

  function openAttendanceRegister() {
    // Temporarily get the blocking popup out of the way so the register can be
    // used. It will be eligible again on the next browser session if still open.
    window.sessionStorage.setItem(`attendance-reminder-deferred:${todayKey}`, "1");
    setDeferred(true);
    setOpen(false);
  }

  if ((!open || (!teamPending && !personalPending)) && deferred && teamPending) {
    return (
      <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-white p-3 shadow-xl sm:inset-x-auto sm:bottom-5 sm:w-full sm:p-4">
        <p className="min-w-0 text-sm font-semibold text-ink-800">Team attendance is still pending today.</p>
        <Link href="/attendance" className="min-h-11 shrink-0 touch-manipulation rounded-xl bg-brand-black px-3 py-2.5 text-center text-xs font-bold text-white sm:px-4 sm:text-sm">
          Open register
        </Link>
      </div>
    );
  }
  if (!open || (!teamPending && !personalPending)) return null;

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-ink-950/50 p-3 sm:flex sm:items-center sm:justify-center sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="attendance-reminder-title"
        className="mx-auto my-0 max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-line bg-white p-4 shadow-2xl sm:my-6 sm:p-7"
      >
        <div className="mb-4 flex items-start gap-3 sm:mb-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-pastel-amber text-pastel-amber-ink sm:h-12 sm:w-12">
            <Clock3 size={22} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-500">Daily reminder · 9:30 AM IST</p>
            <h2 id="attendance-reminder-title" className="mt-1 text-lg font-extrabold text-ink-950 sm:text-xl">
              Please record today&apos;s attendance
            </h2>
            <p className="mt-1 text-sm leading-6 text-ink-600">
              This reminder stays until today&apos;s attendance is on record.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {personalPending && (
            <div className="rounded-2xl border border-line bg-canvas/70 p-3 sm:p-4">
              <div className="flex items-start gap-3">
                <CalendarCheck2 size={18} className="mt-0.5 shrink-0 text-brand-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink-900">Your attendance is not marked</p>
                  <p className="mt-1 text-sm text-ink-600">Mark yourself present and record your check-in time.</p>
                  <form action={markAction} className="mt-3">
                    <button type="submit" disabled={markPending} className="min-h-12 w-full touch-manipulation rounded-xl bg-brand-black px-4 py-3 text-sm font-bold text-white hover:bg-ink-800 disabled:cursor-wait disabled:opacity-70 sm:w-auto">
                      {markPending ? "Saving attendance…" : "Mark my attendance"}
                    </button>
                  </form>
                  {markState.error && (
                    <p role="alert" className="mt-2 rounded-lg bg-pastel-red px-3 py-2 text-sm font-medium text-pastel-red-ink">
                      {markState.error}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {teamPending && (
            <div className="rounded-2xl border border-line bg-canvas/70 p-3 sm:p-4">
              <div className="flex items-start gap-3">
                <Users size={18} className="mt-0.5 shrink-0 text-brand-emerald" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink-900">Team attendance needs attention</p>
                  <p className="mt-1 text-sm text-ink-600">
                    {teamUnmarked} {teamUnmarked === 1 ? "team member has" : "team members have"} no attendance status for today.
                  </p>
                  <Link href="/attendance" onClick={openAttendanceRegister} className="mt-3 inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-xl bg-brand-black px-4 py-3 text-center text-sm font-bold text-white hover:bg-ink-800 sm:w-auto">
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
