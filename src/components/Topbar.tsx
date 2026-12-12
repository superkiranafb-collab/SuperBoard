"use client";

import Link from "next/link";
import RecordImage from "@/components/RecordImage";
import PwaInstallAction from "@/components/PwaInstallAction";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Search, Bell, Sparkles, SlidersHorizontal, LogOut, ChevronDown } from "lucide-react";
import { logoutAction } from "@/lib/actions";
import { initials } from "@/lib/utils";
import type { SessionUser } from "@/lib/auth";

const AVATAR_COLORS = [
  "bg-pastel-blue text-pastel-blue-ink",
  "bg-pastel-amber text-pastel-amber-ink",
  "bg-pastel-indigo text-pastel-indigo-ink",
  "bg-pastel-green text-pastel-green-ink",
];

export default function Topbar({
  user,
  onMenu,
  dateLabel,
  directoryUsers,
  userCount,
}: {
  user: SessionUser;
  onMenu: () => void;
  dateLabel: string;
  directoryUsers: { name: string; avatar?: string | null }[];
  userCount: number;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (query) router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  return (
    <header className="erp-topbar sticky top-0 z-20 min-h-[64px] sm:h-[68px] bg-[#F2F7FD]/85 backdrop-blur-md flex items-center gap-2 sm:gap-3 px-3 sm:px-6 border-b border-line/60">
      <button
        onClick={onMenu}
        className="lg:hidden w-10 h-10 rounded-xl border border-line bg-white flex items-center justify-center text-ink-600"
        aria-label="Open menu"
      >
        <Menu size={19} />
      </button>

      {/* Search */}
      <form onSubmit={onSearch} className="relative min-w-0 flex-1 max-w-xl">
        <Search
          size={16}
          className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-ink-400"
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search orders…"
          className="w-full h-11 rounded-2xl bg-white border border-line pl-9 sm:pl-11 pr-3 sm:pr-11 text-base sm:text-sm outline-none placeholder:text-ink-400 focus:border-brand-emerald focus:ring-2 focus:ring-brand-emerald/15 transition shadow-card"
        />
        <SlidersHorizontal
          size={16}
          className="hidden sm:block absolute right-4 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none"
        />
      </form>

      <div className="ml-auto flex items-center gap-2 sm:gap-4">
        {/* Date */}
        <p className="hidden md:block text-[13px] font-semibold text-ink-600 whitespace-nowrap">
          {dateLabel}
        </p>

        {/* Notifications */}
        <button
          onClick={() => router.push("/finance")}
          className="relative w-10 h-10 rounded-2xl border border-line bg-white flex items-center justify-center text-ink-600 hover:text-ink-900 transition shadow-card"
          aria-label="Notifications"
        >
          <Bell size={18} strokeWidth={1.9} />
          <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-pastel-red-ink border-2 border-white" />
        </button>

        {/* Directory avatar stack */}
        <div className="hidden sm:flex items-center">
          {directoryUsers.slice(0, 3).map((u, i) => (
            <span
              key={i}
              title={u.name}
              className={`w-8 h-8 rounded-full border-2 border-[#F2F7FD] text-[9px] font-extrabold flex items-center justify-center -ml-2 first:ml-0 ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}
            >
              <RecordImage src={u.avatar} name={u.name} className="w-7 h-7"/>
            </span>
          ))}
          {userCount > 3 && (
            <span className="w-8 h-8 rounded-full border-2 border-[#F2F7FD] bg-brand-black text-pastel-green text-[9px] font-extrabold flex items-center justify-center -ml-2">
              +{userCount - 3}
            </span>
          )}
        </div>

        {/* Invite */}
        <button
          onClick={() => router.push("/settings")}
          aria-label="Invite a team member"
          className="h-10 w-10 sm:w-auto px-0 sm:pl-3.5 sm:pr-4 rounded-2xl bg-brand-black text-white text-[13px] font-bold flex items-center justify-center sm:justify-start gap-1.5 hover:bg-ink-800 transition shadow-pill"
        >
          <Sparkles size={15} className="text-pastel-green" />
          <span className="hidden sm:inline">Invite</span>
        </button>

        {/* Account menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-1.5 rounded-2xl hover:bg-white p-1.5 transition"
            aria-label="Account menu"
          >
            <span className="w-9 h-9 rounded-xl bg-pastel-blue text-pastel-blue-ink text-[11px] font-extrabold flex items-center justify-center">
              <RecordImage src={user.avatar} name={user.name} className="w-9 h-9"/>
            </span>
            <ChevronDown size={14} className="text-ink-400 hidden sm:block" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-line shadow-shell p-2 z-30">
              <div className="px-3 py-2 border-b border-canvas mb-1">
                <p className="text-sm font-extrabold text-ink-900">{user.name}</p>
                <p className="text-[11px] text-ink-500">{user.email}</p>
              </div>
              <Link href="/profile" onClick={()=>setMenuOpen(false)} className="block px-3 py-2 text-sm font-semibold hover:bg-canvas rounded-lg">My profile</Link>
              <PwaInstallAction />
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-pastel-red-ink hover:bg-pastel-red transition"
                >
                  <LogOut size={16} /> Sign out
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
