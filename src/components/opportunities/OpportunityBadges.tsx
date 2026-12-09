import {
  AlertTriangle,
  Clock,
  ShieldCheck,
  ShieldQuestion,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
  REGISTRATION_STATUSES,
  VERIFICATION_STATUSES,
} from "@/lib/constants/opportunities";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { getInitials } from "@/lib/utils";
import type {
  ApplicationStatus,
  DeadlinePrecision,
  OpportunityPriority,
  RegistrationStatus,
  VerificationStatus,
} from "@/types/opportunities";

export function PriorityBadge({ priority }: { priority: OpportunityPriority }) {
  const meta =
    OPPORTUNITY_PRIORITIES.find((p) => p.value === priority) ??
    OPPORTUNITY_PRIORITIES[3]!;
  return <Badge variant={meta.tone}>{meta.label}</Badge>;
}

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const meta =
    OPPORTUNITY_STATUSES.find((s) => s.value === status) ??
    OPPORTUNITY_STATUSES[1]!;
  return <Badge variant={meta.tone}>{meta.label}</Badge>;
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const meta =
    VERIFICATION_STATUSES.find((v) => v.value === status) ??
    VERIFICATION_STATUSES[0]!;
  return (
    <Badge variant={meta.tone}>
      {status === "officially_verified" ? (
        <ShieldCheck className="h-3 w-3" />
      ) : status === "suspicious" ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <ShieldQuestion className="h-3 w-3" />
      )}
      {meta.label}
    </Badge>
  );
}

export function RegistrationBadge({ status }: { status: RegistrationStatus }) {
  const meta =
    REGISTRATION_STATUSES.find((r) => r.value === status) ??
    REGISTRATION_STATUSES[0]!;
  return <Badge variant={meta.tone}>Reg: {meta.label}</Badge>;
}

export function DeadlineBadge({
  deadlineDate,
  deadlineAt,
  deadlinePrecision,
  userTimezone = "UTC",
}: {
  deadlineDate: string | null | undefined;
  deadlineAt: string | null | undefined;
  deadlinePrecision: DeadlinePrecision | null | undefined;
  userTimezone?: string;
}) {
  const analysis = analyzeDeadline(
    {
      deadline_date: deadlineDate,
      deadline_at: deadlineAt,
      deadline_precision: deadlinePrecision,
    },
    userTimezone
  );

  return (
    <span
      title={
        analysis.timeUnspecified
          ? `${analysis.displayDate} — Closing time unspecified`
          : analysis.displayDate
      }
      className="inline-flex items-center gap-1"
    >
      <Badge variant={analysis.urgencyTone} className="tabular-nums">
        <Clock className="h-3 w-3" />
        {analysis.remainingLabel}
      </Badge>
    </span>
  );
}

export function OrganizationAvatar({
  name,
  logoUrl,
}: {
  name: string | null | undefined;
  logoUrl?: string | null;
}) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt={name || "Organization"}
        className="h-8 w-8 shrink-0 rounded-md border border-[#E2E8F0] bg-white object-contain p-0.5"
      />
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#EEF2FF] text-xs font-semibold text-[#4F46E5]">
      {getInitials(name, "OP")}
    </span>
  );
}
