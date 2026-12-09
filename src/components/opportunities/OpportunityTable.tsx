"use client";

import * as React from "react";
import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  Bookmark,
  Columns3,
  ExternalLink,
  Pin,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
} from "@/lib/constants/opportunities";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import {
  DeadlineBadge,
  OrganizationAvatar,
  VerificationBadge,
} from "@/components/opportunities/OpportunityBadges";
import type {
  ApplicationStatus,
  OpportunityPriority,
  OpportunityRecord,
} from "@/types/opportunities";

interface OpportunityTableProps {
  items: OpportunityRecord[];
  userTimezone?: string;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (checked: boolean) => void;
  onChangePriority: (id: string, priority: OpportunityPriority) => void;
  onChangeStatus: (id: string, status: ApplicationStatus) => void;
  onToggleBookmark: (opp: OpportunityRecord) => void;
  onTogglePin?: (opp: OpportunityRecord) => void;
  hiddenColumns?: string[];
  onHiddenColumnsChange?: (cols: string[]) => void;
}

export function OpportunityTable({
  items,
  userTimezone = "UTC",
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onChangePriority,
  onChangeStatus,
  onToggleBookmark,
  onTogglePin,
  hiddenColumns = [],
  onHiddenColumnsChange,
}: OpportunityTableProps) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(
    () => {
      const vis: VisibilityState = {};
      for (const col of hiddenColumns) vis[col] = false;
      return vis;
    }
  );

  const allSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  const columns = React.useMemo<ColumnDef<OpportunityRecord>[]>(
    () => [
      {
        id: "select",
        size: 40,
        enableResizing: false,
        header: () => (
          <Checkbox
            aria-label="Select all opportunities"
            checked={allSelected}
            onCheckedChange={(v) => onToggleSelectAll(Boolean(v))}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={`Select ${row.original.title}`}
            checked={selectedIds.includes(row.original.id)}
            onCheckedChange={() => onToggleSelect(row.original.id)}
          />
        ),
      },
      {
        accessorKey: "title",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="inline-flex items-center gap-1 font-medium cursor-pointer"
          >
            Opportunity
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        size: 260,
        cell: ({ row }) => {
          const opp = row.original;
          return (
            <div className="flex items-center gap-2.5 min-w-0">
              <OrganizationAvatar
                name={opp.organization ?? opp.title}
                logoUrl={opp.organization_logo_url}
              />
              <div className="min-w-0">
                <Link
                  href={`/opportunities/${opp.id}`}
                  className="block truncate font-medium text-[#0F172A] hover:text-[#4F46E5] hover:underline"
                >
                  {opp.title}
                </Link>
                {opp.enrichment_status === "pending_enrichment" && (
                  <span className="text-[10px] font-medium text-[#D97706]">
                    Pending AI enrichment
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "organization",
        header: "Organization",
        size: 140,
        cell: ({ row }) => (
          <span className="truncate text-xs text-[#475569]">
            {row.original.organization || "—"}
          </span>
        ),
      },
      {
        id: "category",
        accessorFn: (row) => row.category?.name ?? "Other",
        header: "Category",
        size: 135,
        cell: ({ row }) => {
          const cat = row.original.category;
          return cat ? (
            <Badge>
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              {cat.name}
            </Badge>
          ) : (
            <Badge>Other</Badge>
          );
        },
      },
      {
        accessorKey: "priority",
        header: "Priority",
        size: 115,
        cell: ({ row }) => (
          <select
            aria-label={`Priority for ${row.original.title}`}
            value={row.original.priority}
            onChange={(e) =>
              onChangePriority(
                row.original.id,
                e.target.value as OpportunityPriority
              )
            }
            className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A] cursor-pointer"
          >
            {OPPORTUNITY_PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        ),
      },
      {
        id: "deadline",
        accessorFn: (row) => row.deadline_date ?? row.deadline_at ?? "9999-12-31",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="inline-flex items-center gap-1 font-medium cursor-pointer"
          >
            Deadline &amp; Remaining
            <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        size: 190,
        cell: ({ row }) => (
          <DeadlineBadge
            deadlineDate={row.original.deadline_date}
            deadlineAt={row.original.deadline_at}
            deadlinePrecision={row.original.deadline_precision}
            userTimezone={userTimezone}
          />
        ),
      },
      {
        accessorKey: "application_status",
        header: "Application Status",
        size: 135,
        cell: ({ row }) => (
          <select
            aria-label={`Status for ${row.original.title}`}
            value={row.original.application_status}
            onChange={(e) =>
              onChangeStatus(
                row.original.id,
                e.target.value as ApplicationStatus
              )
            }
            className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A] cursor-pointer"
          >
            {OPPORTUNITY_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        ),
      },
      {
        accessorKey: "verification_status",
        header: "Verification",
        size: 145,
        cell: ({ row }) => (
          <VerificationBadge status={row.original.verification_status} />
        ),
      },
      {
        accessorKey: "discovery_source",
        header: "Source",
        size: 120,
        cell: ({ row }) => (
          <span className="text-xs text-[#64748B]">
            {row.original.discovery_source || "Manual"}
          </span>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Date Added",
        size: 110,
        cell: ({ row }) => (
          <span className="tabular-nums text-xs text-[#64748B]">
            {row.original.created_at.slice(0, 10)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        size: 120,
        enableResizing: false,
        cell: ({ row }) => {
          const opp = row.original;
          const safeAppUrl = sanitizeExternalUrl(opp.application_url);
          const isBookmarked = Boolean(opp.bookmark);
          const isPinned = Boolean(opp.bookmark?.is_pinned);

          return (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                aria-label={
                  isBookmarked ? "Remove bookmark" : "Bookmark opportunity"
                }
                onClick={() => onToggleBookmark(opp)}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    isBookmarked
                      ? "fill-[#4F46E5] text-[#4F46E5]"
                      : "text-[#64748B]"
                  }`}
                />
              </Button>
              {onTogglePin && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  aria-label={isPinned ? "Unpin" : "Pin"}
                  onClick={() => onTogglePin(opp)}
                >
                  <Pin
                    className={`h-3.5 w-3.5 ${
                      isPinned ? "fill-[#D97706] text-[#D97706]" : "text-[#64748B]"
                    }`}
                  />
                </Button>
              )}
              {safeAppUrl && (
                <a
                  href={safeAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open application link"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F46E5]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          );
        },
      },
    ],
    [
      allSelected,
      selectedIds,
      userTimezone,
      onToggleSelect,
      onToggleSelectAll,
      onChangePriority,
      onChangeStatus,
      onToggleBookmark,
      onTogglePin,
    ]
  );

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: items,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(columnVisibility) : updater;
      setColumnVisibility(next);
      onHiddenColumnsChange?.(
        Object.entries(next)
          .filter(([, visible]) => visible === false)
          .map(([k]) => k)
      );
    },
    columnResizeMode: "onChange",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" className="h-8 text-xs">
              <Columns3 className="h-3.5 w-3.5" />
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {table
              .getAllColumns()
              .filter((col) => col.getCanHide() && col.id !== "select" && col.id !== "actions")
              .map((col) => (
                <DropdownMenuItem
                  key={col.id}
                  onSelect={(e) => {
                    e.preventDefault();
                    col.toggleVisibility(!col.getIsVisible());
                  }}
                >
                  <Checkbox checked={col.getIsVisible()} className="mr-2" />
                  <span className="capitalize text-xs">
                    {col.id.replace(/_/g, " ")}
                  </span>
                </DropdownMenuItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Desktop / Tablet Sticky-Header Resizable Table */}
      <div className="hidden overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white md:block">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    style={{ width: header.getSize() }}
                    className="relative whitespace-nowrap px-3 py-2.5 select-none"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                    {header.column.getCanResize() && (
                      <div
                        onMouseDown={header.getResizeHandler()}
                        onTouchStart={header.getResizeHandler()}
                        className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-[#4F46E5]/40"
                      />
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className="transition-colors hover:bg-[#F8FAFC]/80"
              >
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    style={{ width: cell.column.getSize() }}
                    className="px-3 py-2.5 align-middle"
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Responsive Card Fallback */}
      <div className="space-y-2.5 md:hidden">
        {items.map((opp) => (
          <div
            key={opp.id}
            className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Checkbox
                  checked={selectedIds.includes(opp.id)}
                  onCheckedChange={() => onToggleSelect(opp.id)}
                />
                <Link
                  href={`/opportunities/${opp.id}`}
                  className="truncate text-sm font-semibold text-[#0F172A]"
                >
                  {opp.title}
                </Link>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                onClick={() => onToggleBookmark(opp)}
              >
                <Bookmark
                  className={`h-4 w-4 ${
                    opp.bookmark ? "fill-[#4F46E5] text-[#4F46E5]" : "text-[#64748B]"
                  }`}
                />
              </Button>
            </div>
            <div className="text-xs text-[#64748B]">
              {opp.organization || "No organization"} · {opp.category?.name ?? "Other"}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <DeadlineBadge
                deadlineDate={opp.deadline_date}
                deadlineAt={opp.deadline_at}
                deadlinePrecision={opp.deadline_precision}
                userTimezone={userTimezone}
              />
              <VerificationBadge status={opp.verification_status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
