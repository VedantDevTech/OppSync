"use client";

import * as React from "react";
import { Suspense } from "react";
import { WorkspaceSidebar } from "@/components/layout/WorkspaceSidebar";
import { WorkspaceTopbar } from "@/components/layout/WorkspaceTopbar";
import { CommandPalette } from "@/components/layout/CommandPalette";

interface WorkspaceShellProps {
  initialCollapsed: boolean;
  userName: string | null;
  userEmail: string;
  avatarUrl: string | null;
  children: React.ReactNode;
}

export function WorkspaceShell({
  initialCollapsed,
  userName,
  userEmail,
  avatarUrl,
  children,
}: WorkspaceShellProps) {
  const [collapsed, setCollapsed] = React.useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);

  const toggleCollapse = async () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      await fetch("/api/v1/preferences/sidebar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sidebarCollapsed: next }),
      });
    } catch {
      // Non-blocking preference persistence
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] text-[#0F172A]">
      <Suspense fallback={<div className="hidden w-60 border-r border-[#E2E8F0] bg-[#F8FAFC] lg:block" />}>
        <WorkspaceSidebar
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </Suspense>

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <WorkspaceTopbar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          onOpenMobile={() => setMobileOpen(true)}
          onOpenCommandPalette={() => setCmdOpen(true)}
          userName={userName}
          userEmail={userEmail}
          avatarUrl={avatarUrl}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}
