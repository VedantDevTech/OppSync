"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BOTTOM_UTILITY_NAV,
  PRIMARY_SIDEBAR_MODULES,
} from "@/lib/constants/navigation";
import { ModuleIcon } from "@/components/layout/ModuleIcon";
import { cn } from "@/lib/utils";

interface WorkspaceSidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function WorkspaceSidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
}: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeSection = searchParams.get("section");

  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({});

  const toggleGroup = (id: string, currentlyExpanded: boolean) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !currentlyExpanded }));
  };

  const renderSidebarBody = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex h-full flex-col bg-[#F8FAFC]">
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-[#E2E8F0] px-3.5",
            isCompact ? "justify-center" : "justify-between"
          )}
        >
          <Link
            href="/dashboard"
            aria-label="OppSync Dashboard"
            onClick={isMobile ? onCloseMobile : undefined}
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <OppSyncLogo variant={isCompact ? "compact" : "full"} size="sm" />
          </Link>
          {isMobile && (
            <button
              type="button"
              aria-label="Close navigation drawer"
              onClick={onCloseMobile}
              className="rounded-md p-1.5 text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Exact 12 Primary Modules */}
        <nav
          aria-label="Workspace Modules"
          className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5"
        >
          {PRIMARY_SIDEBAR_MODULES.map((mod) => {
            const isActive =
              pathname === mod.href || pathname.startsWith(`${mod.href}/`);
            const hasSubsections = Boolean(mod.subsections?.length);
            const isExpanded = expandedGroups[mod.id] ?? isActive;

            const linkEl = (
              <div className="flex items-center">
                <Link
                  href={mod.href}
                  onClick={isMobile ? onCloseMobile : undefined}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex flex-1 items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]",
                    isActive
                      ? "bg-[#EEF2FF] text-[#4F46E5]"
                      : "text-[#475569] hover:bg-white hover:text-[#0F172A]",
                    isCompact && "justify-center px-2"
                  )}
                >
                  <ModuleIcon
                    name={mod.iconName}
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive
                        ? "text-[#4F46E5]"
                        : "text-[#64748B] group-hover:text-[#0F172A]"
                    )}
                  />
                  {!isCompact && <span className="truncate">{mod.label}</span>}
                </Link>

                {!isCompact && hasSubsections && (
                  <button
                    type="button"
                    aria-label={`Toggle ${mod.label} subsections`}
                    aria-expanded={isExpanded}
                    onClick={() => toggleGroup(mod.id, isExpanded)}
                    className="ml-0.5 rounded p-1.5 text-[#94A3B8] hover:bg-white hover:text-[#0F172A] cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            );

            return (
              <div key={mod.id}>
                {isCompact ? (
                  <Tooltip>
                    <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                    <TooltipContent side="right">{mod.label}</TooltipContent>
                  </Tooltip>
                ) : (
                  linkEl
                )}

                {!isCompact && hasSubsections && isExpanded && (
                  <div className="ml-4 mt-0.5 space-y-0.5 border-l border-[#E2E8F0] pl-2.5 py-1">
                    {mod.subsections!.map((sub) => {
                      const subParam = new URLSearchParams(
                        sub.href.split("?")[1] ?? ""
                      ).get("section");
                      const isSubActive = isActive && activeSection === subParam;
                      return (
                        <Link
                          key={sub.id}
                          href={sub.href}
                          onClick={isMobile ? onCloseMobile : undefined}
                          className={cn(
                            "block rounded px-2 py-1 text-xs transition-colors",
                            isSubActive
                              ? "bg-white font-medium text-[#4F46E5] shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                              : "text-[#64748B] hover:bg-white/70 hover:text-[#0F172A]"
                          )}
                        >
                          {sub.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Utility Controls: Settings, Help, My Profile */}
        <div className="shrink-0 border-t border-[#E2E8F0] px-2.5 py-2.5 space-y-0.5">
          {BOTTOM_UTILITY_NAV.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const linkEl = (
              <Link
                href={item.href}
                onClick={isMobile ? onCloseMobile : undefined}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]",
                  isActive
                    ? "bg-[#EEF2FF] text-[#4F46E5]"
                    : "text-[#475569] hover:bg-white hover:text-[#0F172A]",
                  isCompact && "justify-center px-2"
                )}
              >
                <ModuleIcon name={item.iconName} className="h-4 w-4 shrink-0" />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </Link>
            );

            return isCompact ? (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              <React.Fragment key={item.id}>{linkEl}</React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={150}>
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary Sidebar"
        className={cn(
          "hidden shrink-0 border-r border-[#E2E8F0] transition-[width] duration-200 lg:block",
          collapsed ? "w-16" : "w-60"
        )}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile Navigation Drawer"
            className="relative z-10 h-full w-72 border-r border-[#E2E8F0] bg-[#F8FAFC] shadow-xl"
          >
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </TooltipProvider>
  );
}
