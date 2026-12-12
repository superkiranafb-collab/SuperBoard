"use client";

import { useCallback, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import AttendanceReminder from "@/components/AttendanceReminder";
import type { SessionUser } from "@/lib/auth";

export default function ErpShell({
  children,
  user,
  companyName,
  pendingOrders,
  activeStaff,
  directoryUsers,
  userCount,
  dateLabel,
  attendanceTodayKey,
  teamAttendancePending,
  teamAttendanceUnmarked,
  personalAttendancePending,
}: {
  children: React.ReactNode;
  user: SessionUser;
  companyName: string;
  pendingOrders: number;
  activeStaff: number;
  directoryUsers: { name: string; avatar?: string | null }[];
  userCount: number;
  dateLabel: string;
  attendanceTodayKey: string;
  teamAttendancePending: boolean;
  teamAttendanceUnmarked: number;
  personalAttendancePending: boolean;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const openSidebar = useCallback(() => setSidebarOpen(true), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar
        open={sidebarOpen}
        onClose={closeSidebar}
        user={user}
        companyName={companyName}
        pendingOrders={pendingOrders}
        activeStaff={activeStaff}
      />
      <div className="lg:pl-[268px] flex flex-col min-h-screen">
        <Topbar
          user={user}
          onMenu={openSidebar}
          dateLabel={dateLabel}
          directoryUsers={directoryUsers}
          userCount={userCount}
        />
        <AttendanceReminder
          todayKey={attendanceTodayKey}
          teamPending={teamAttendancePending}
          teamUnmarked={teamAttendanceUnmarked}
          personalPending={personalAttendancePending}
        />
        <main id="main-content" className="erp-main min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6 w-full max-w-[1560px] mx-auto">
          {children}
        </main>
        <footer className="px-6 pb-5 text-center text-[11px] text-ink-400">
          {companyName} Business Suite · SuperGate ERP · Next.js 15 · Prisma · PostgreSQL
        </footer>
      </div>
    </div>
  );
}
