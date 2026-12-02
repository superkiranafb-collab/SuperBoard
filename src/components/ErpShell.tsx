"use client";

import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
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
}: {
  children: React.ReactNode;
  user: SessionUser;
  companyName: string;
  pendingOrders: number;
  activeStaff: number;
  directoryUsers: { name: string; avatar?: string | null }[];
  userCount: number;
  dateLabel: string;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        companyName={companyName}
        pendingOrders={pendingOrders}
        activeStaff={activeStaff}
      />
      <div className="lg:pl-[268px] flex flex-col min-h-screen">
        <Topbar
          user={user}
          onMenu={() => setSidebarOpen(true)}
          dateLabel={dateLabel}
          directoryUsers={directoryUsers}
          userCount={userCount}
        />
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6 w-full max-w-[1560px] mx-auto">
          {children}
        </main>
        <footer className="px-6 pb-5 text-center text-[11px] text-ink-400">
          {companyName} Business Suite · SuperGate ERP · Next.js 15 · Prisma · PostgreSQL
        </footer>
      </div>
    </div>
  );
}
