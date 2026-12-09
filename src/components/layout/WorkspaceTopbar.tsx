"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronRight,
  HelpCircle,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  UserCircle,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BOTTOM_UTILITY_NAV,
  PRIMARY_SIDEBAR_MODULES,
} from "@/lib/constants/navigation";
import { createClient } from "@/lib/supabase/client";
import { getInitials } from "@/lib/utils";
import type { InAppNotificationRecord } from "@/types/productivity";

interface WorkspaceTopbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  onOpenCommandPalette: () => void;
  userName: string | null;
  userEmail: string;
  avatarUrl: string | null;
}

export function WorkspaceTopbar({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
  onOpenCommandPalette,
  userName,
  userEmail,
  avatarUrl,
}: WorkspaceTopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [notifications, setNotifications] = React.useState<
    InAppNotificationRecord[]
  >([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  const loadNotifications = React.useCallback(async () => {
    try {
      const res = await fetch("/api/v1/notifications");
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: {
          notifications: InAppNotificationRecord[];
          unreadCount: number;
        };
      };
      if (json.data) {
        setNotifications(json.data.notifications);
        setUnreadCount(json.data.unreadCount);
      }
    } catch {
      // Non-blocking notification fetch
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetch("/api/v1/notifications")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            data?: {
              notifications: InAppNotificationRecord[];
              unreadCount: number;
            };
          } | null
        ) => {
          if (active && json?.data) {
            setNotifications(json.data.notifications);
            setUnreadCount(json.data.unreadCount);
          }
        }
      )
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const handleNotificationAction = async (
    action: "mark_read" | "mark_all_read" | "dismiss" | "snooze",
    id?: string
  ) => {
    const res = await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, id, snoozeMinutes: 60 }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          notifications: InAppNotificationRecord[];
          unreadCount: number;
        };
      };
      if (json.data) {
        setNotifications(json.data.notifications);
        setUnreadCount(json.data.unreadCount);
      }
    }
  };

  const currentLabel = React.useMemo(() => {
    const primary = PRIMARY_SIDEBAR_MODULES.find(
      (m) => pathname === m.href || pathname.startsWith(`${m.href}/`)
    );
    if (primary) return primary.label;
    const util = BOTTOM_UTILITY_NAV.find(
      (u) => pathname === u.href || pathname.startsWith(`${u.href}/`)
    );
    if (util) return util.label;
    return "Workspace";
  }, [pathname]);

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/sign-in");
    router.refresh();
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
      {/* Left: Toggles & Breadcrumbs */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onOpenMobile}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] lg:hidden cursor-pointer"
        >
          <Menu className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
          className="hidden h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] lg:inline-flex cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
          <Link
            href="/dashboard"
            className="hidden font-medium text-[#64748B] hover:text-[#0F172A] sm:inline"
          >
            OppSync
          </Link>
          <ChevronRight className="hidden h-3.5 w-3.5 text-[#94A3B8] sm:inline" />
          <span className="truncate font-semibold text-[#0F172A]">
            {currentLabel}
          </span>
        </nav>
      </div>

      {/* Right: Search / Command Palette, Quick Create, Notifications, Profile */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette and route search"
          className="flex h-8 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs text-[#64748B] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A] sm:w-56 sm:justify-between cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Jump to module...</span>
          </span>
          <kbd className="hidden rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] sm:inline">
            Ctrl+K
          </kbd>
        </button>

        {/* Quick Create */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" aria-label="Quick create">
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Quick Create</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Create Opportunity</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/ai-intelligence">
                Smart Import with Gemini
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/opportunities">
                Add Opportunity
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/opportunities">
                Quick Save URL
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/important-opportunities">
                Add Important Opportunity
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Productivity</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/daily-tasks">New Task</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/calendar">New Calendar Event</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/priority-reminders">New Reminder</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Upcoming Modules</DropdownMenuLabel>
            <DropdownMenuItem disabled>
              Create Skill Tracker <span className="ml-auto text-[10px] text-[#94A3B8]">Phase 10</span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled>
              Add Career Asset <span className="ml-auto text-[10px] text-[#94A3B8]">Phase 11</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notification Center */}
        <DropdownMenu onOpenChange={(open) => { if (open) void loadNotifications(); }}>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Notification center"
              className="relative h-8 w-8"
            >
              <Bell className="h-4 w-4 text-[#475569]" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#4F46E5] px-1 text-[10px] font-semibold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 p-3">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs font-semibold text-[#0F172A]">
                Notification Center
              </span>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => handleNotificationAction("mark_all_read")}
                  className="text-[11px] font-medium text-[#4F46E5] hover:underline"
                >
                  Mark all read
                </button>
              ) : (
                <Link
                  href="/priority-reminders"
                  className="text-[11px] font-medium text-[#4F46E5] hover:underline"
                >
                  Manage Alerts
                </Link>
              )}
            </div>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#64748B]">
                You&apos;re all caught up. Scheduled alerts appear here automatically.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto py-1">
                {notifications.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-md border p-2 text-xs ${
                      n.is_read
                        ? "border-[#E2E8F0] bg-white"
                        : "border-indigo-200 bg-indigo-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#0F172A]">
                        {n.title}
                      </span>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {n.priority}
                      </Badge>
                    </div>
                    {n.body && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">
                        {n.body}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() =>
                            handleNotificationAction("mark_read", n.id)
                          }
                          className="font-medium text-[#4F46E5] hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleNotificationAction("snooze", n.id)
                        }
                        className="text-[#64748B] hover:underline"
                      >
                        Snooze 1h
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleNotificationAction("dismiss", n.id)
                        }
                        className="text-[#94A3B8] hover:text-red-600"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex items-center gap-2 rounded-full p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
            >
              <Avatar className="h-8 w-8">
                {avatarUrl ? <AvatarImage src={avatarUrl} alt={userName || "User"} /> : null}
                <AvatarFallback>{getInitials(userName, userEmail)}</AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="truncate text-xs font-semibold text-[#0F172A]">
                {userName || "OppSync Member"}
              </div>
              <div className="truncate text-[11px] font-normal text-[#64748B]">
                {userEmail}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/profile">
                <UserCircle className="h-4 w-4 text-[#64748B]" />
                My Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <Settings className="h-4 w-4 text-[#64748B]" />
                Settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/help">
                <HelpCircle className="h-4 w-4 text-[#64748B]" />
                Help
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut} className="text-[#DC2626]">
              <LogOut className="h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
