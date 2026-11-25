"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Clock, Link2, LogOut, Send } from "lucide-react";
import { API_URL, api } from "@/lib/api";
import { useApp } from "@/components/AppProvider";
import type { SlackStatus } from "@/types";

interface NavItemProps {
  href: string;
  label: string;
  count: number;
  active: boolean;
  icon: ReactNode;
}

function NavItem({ href, label, count, active, icon }: NavItemProps) {
  return (
    <Link
      href={href}
      className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
        active ? "bg-[#e6f5ec] font-semibold" : "hover:bg-gray-50"
      }`}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        {label}
      </span>
      <span className="text-xs text-gray-500">{count}</span>
    </Link>
  );
}

export default function Sidebar() {
  const { user, counts, toast } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [slack, setSlack] = useState<SlackStatus | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    api
      .get<SlackStatus>("/api/slack/status")
      .then(setSlack)
      .catch(() => setSlack(null));
  }, [menuOpen]);

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    router.replace("/login");
  };

  const connectSlack = () => {
    window.location.href = `${API_URL}/api/slack/connect`;
  };

  const disconnectSlack = async () => {
    try {
      await api.del("/api/slack");
      setSlack({ connected: false });
      toast("Slack disconnected", "info");
    } catch {
      toast("Could not disconnect Slack", "error");
    }
    setMenuOpen(false);
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col gap-3 border-r border-gray-100 p-3">
      <div className="px-1 pt-1 font-mono text-3xl font-black tracking-tighter">ONB</div>

      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2.5 rounded-lg bg-gray-100 px-2.5 py-2 text-left"
        >
          {user.avatar ? (
              <img
              src={user.avatar}
              alt=""
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#00a843] text-sm font-medium text-white">
              {(user.name ?? user.email).charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.name ?? "Account"}</span>
            <span className="block truncate text-[11px] text-gray-500">{user.email}</span>
          </span>
          <ChevronDown size={16} className="shrink-0 text-gray-400" />
        </button>

        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
              {slack?.connected ? (
                <button
                  type="button"
                  onClick={disconnectSlack}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <Link2 size={16} />
                  <span className="truncate">
                    Disconnect Slack{slack.team_name ? ` (${slack.team_name})` : ""}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={connectSlack}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <Link2 size={16} />
                  Connect Slack
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
              >
                <LogOut size={16} />
                Log out
              </button>
            </div>
          </>
        )}
      </div>

      <Link
        href="/dashboard/compose"
        className="rounded-full border border-[#00a843] py-1.5 text-center text-sm font-medium text-[#00a843] hover:bg-green-50"
      >
        Compose
      </Link>

      <nav className="flex flex-col gap-1">
        <span className="px-3 pb-1 pt-2 text-[10px] text-gray-400">CORE</span>
        <NavItem
          href="/dashboard/scheduled"
          label="Scheduled"
          count={counts.scheduled}
          active={pathname.startsWith("/dashboard/scheduled")}
          icon={<Clock size={16} />}
        />
        <NavItem
          href="/dashboard/sent"
          label="Sent"
          count={counts.sent}
          active={pathname.startsWith("/dashboard/sent")}
          icon={<Send size={16} />}
        />
      </nav>
    </aside>
  );
}