import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_DASHBOARD_WIDGET_ORDER } from "@/lib/constants/opportunities";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { listSmartImportJobs } from "@/services/ai/smart-import.service";
import { listCalendarBundle } from "@/services/calendar.service";
import { ensureUserCategories } from "@/services/category-tag.service";
import { listRemindersBundle } from "@/services/reminder.service";
import {
  getProductivityAnalytics,
  listTasksBundle,
} from "@/services/task.service";
import type {
  DashboardPreferencesRecord,
  OpportunityActivityRecord,
  OpportunityBookmark,
  OpportunityCategory,
  OpportunityRecord,
} from "@/types/opportunities";
import type {
  CalendarEventRecord,
  ReminderRecord,
  TaskRecord,
} from "@/types/productivity";

export interface DashboardBundle {
  preferences: DashboardPreferencesRecord;
  metrics: {
    totalSaved: number;
    activeOpportunities: number;
    importantOpportunities: number;
    upcomingDeadlines: number;
    applicationsSubmitted: number;
    shortlistedApplications: number;
    selectedApplications: number;
    closingSoon: number;
  };
  upcomingDeadlines: OpportunityRecord[];
  importantOpportunities: OpportunityRecord[];
  categoryOverview: Array<{
    categoryId: string;
    name: string;
    color: string;
    count: number;
  }>;
  pipelineCounts: Array<{
    status: string;
    label: string;
    count: number;
  }>;
  recentActivity: OpportunityActivityRecord[];
  recentOpportunities: OpportunityRecord[];
  categories: OpportunityCategory[];
  productivity?: {
    todayEvents: CalendarEventRecord[];
    todayTasks: TaskRecord[];
    activeReminders: ReminderRecord[];
    conflictsCount: number;
    weeklyFocusMinutes: number;
    taskCompletionRate: number;
    overdueTaskCount: number;
  };
  aiOverview?: {
    officiallyVerifiedCount: number;
    partiallyVerifiedCount: number;
    unverifiedCount: number;
    eligibleCount: number;
    potentiallyEligibleCount: number;
    pendingImportJobs: number;
    recentImports: Array<{
      id: string;
      input_type: string;
      status: string;
      title: string;
      created_at: string;
    }>;
  };
  internshipOverview?: {
    newlyDiscovered: number;
    eligibleCount: number;
    activeSources: number;
    latestReportSummary: string | null;
    latestReportDate: string | null;
  };
  hackathonOverview?: {
    verifiedOpen: number;
    eligibleCount: number;
    nearbyCount: number;
    activeParticipations: number;
    latestReportSummary: string | null;
    latestReportDate: string | null;
  };
  eventOverview?: {
    verifiedOpen: number;
    nearbyCount: number;
    freeCount: number;
    registeredCount: number;
    latestReportSummary: string | null;
    latestReportDate: string | null;
  };
  socialOverview?: {
    activeChannels: number;
    videosSkippedPrefilter: number;
    verifiedSocialLeads: number;
    needsReviewCount: number;
    latestReportSummary: string | null;
    latestReportDate: string | null;
  };
}

export async function getOrCreateDashboardPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<DashboardPreferencesRecord> {
  const { data, error } = await supabase
    .from("dashboard_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (data) {
    return data as DashboardPreferencesRecord;
  }

  const { data: created, error: createErr } = await supabase
    .from("dashboard_preferences")
    .upsert(
      {
        user_id: userId,
        layout_density: "comfortable",
        widget_order: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
        hidden_widgets: [],
        opportunity_table_prefs: { pageSize: 20, hiddenColumns: [] },
        important_view_pref: "card",
        saved_filter_presets: [],
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (createErr || !created) {
    throw new Error(createErr?.message || "Failed to initialize dashboard preferences.");
  }

  return created as DashboardPreferencesRecord;
}

export async function getDashboardBundle(
  supabase: SupabaseClient,
  userId: string,
  userTimezone = "UTC"
): Promise<DashboardBundle> {
  const [preferences, categories, oppsRes, bookmarksRes, activityRes] =
    await Promise.all([
      getOrCreateDashboardPreferences(supabase, userId),
      ensureUserCategories(supabase, userId),
      supabase
        .from("opportunities")
        .select("*")
        .eq("user_id", userId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      supabase
        .from("opportunity_bookmarks")
        .select("*")
        .eq("user_id", userId)
        .order("is_pinned", { ascending: false })
        .order("pin_order", { ascending: true }),
      supabase
        .from("opportunity_activity")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

  if (oppsRes.error) throw new Error(oppsRes.error.message);
  if (bookmarksRes.error) throw new Error(bookmarksRes.error.message);
  if (activityRes.error) throw new Error(activityRes.error.message);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const bookmarkMap = new Map(
    ((bookmarksRes.data ?? []) as OpportunityBookmark[]).map((b) => [
      b.opportunity_id,
      b,
    ])
  );

  const allOpps = ((oppsRes.data ?? []) as OpportunityRecord[]).map((opp) => ({
    ...opp,
    category: opp.category_id ? categoryMap.get(opp.category_id) ?? null : null,
    bookmark: bookmarkMap.get(opp.id) ?? null,
  }));

  const nonArchived = allOpps.filter((o) => !o.is_archived && o.application_status !== "archived");

  let upcomingCount = 0;
  let closingSoonCount = 0;
  const upcomingList: OpportunityRecord[] = [];

  for (const opp of nonArchived) {
    const analysis = analyzeDeadline(opp, userTimezone);
    if (
      !analysis.isPassed &&
      analysis.bucket !== "unknown" &&
      (analysis.daysRemaining ?? 999) <= 30
    ) {
      upcomingCount++;
      upcomingList.push(opp);
    }
    if (
      !analysis.isPassed &&
      analysis.bucket !== "unknown" &&
      (analysis.daysRemaining ?? 999) <= 7
    ) {
      closingSoonCount++;
    }
  }

  upcomingList.sort((a, b) => {
    const da = a.deadline_date ?? a.deadline_at ?? "9999-12-31";
    const db = b.deadline_date ?? b.deadline_at ?? "9999-12-31";
    return da.localeCompare(db);
  });

  const importantOpps = nonArchived
    .filter((o) => Boolean(o.bookmark))
    .sort((a, b) => {
      const pinDiff = Number(b.bookmark?.is_pinned ?? false) - Number(a.bookmark?.is_pinned ?? false);
      if (pinDiff !== 0) return pinDiff;
      return (a.bookmark?.pin_order ?? 0) - (b.bookmark?.pin_order ?? 0);
    });

  const submittedStatuses = new Set([
    "applied",
    "assessment",
    "interview",
    "shortlisted",
    "selected",
    "rejected",
    "completed",
  ]);

  const metrics = {
    totalSaved: allOpps.length,
    activeOpportunities: nonArchived.filter(
      (o) => !["rejected", "expired", "completed"].includes(o.application_status)
    ).length,
    importantOpportunities: importantOpps.length,
    upcomingDeadlines: upcomingCount,
    applicationsSubmitted: allOpps.filter((o) =>
      submittedStatuses.has(o.application_status)
    ).length,
    shortlistedApplications: allOpps.filter(
      (o) => o.application_status === "shortlisted"
    ).length,
    selectedApplications: allOpps.filter(
      (o) => o.application_status === "selected"
    ).length,
    closingSoon: closingSoonCount,
  };

  // Category distribution from actual stored non-archived opportunities
  const catCountMap = new Map<string, number>();
  for (const opp of nonArchived) {
    if (opp.category_id) {
      catCountMap.set(opp.category_id, (catCountMap.get(opp.category_id) ?? 0) + 1);
    }
  }

  const categoryOverview = categories
    .filter((c) => !c.is_archived)
    .map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      count: catCountMap.get(c.id) ?? 0,
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  const pipelineStages = [
    { status: "interested", label: "Interested" },
    { status: "preparing", label: "Preparing" },
    { status: "applied", label: "Applied" },
    { status: "assessment", label: "Assessment" },
    { status: "interview", label: "Interview" },
    { status: "shortlisted", label: "Shortlisted" },
    { status: "selected", label: "Selected" },
    { status: "rejected", label: "Rejected" },
  ];

  const statusCountMap = new Map<string, number>();
  for (const opp of nonArchived) {
    statusCountMap.set(
      opp.application_status,
      (statusCountMap.get(opp.application_status) ?? 0) + 1
    );
  }

  const pipelineCounts = pipelineStages.map((s) => ({
    ...s,
    count: statusCountMap.get(s.status) ?? 0,
  }));

  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const [
    calBundle,
    taskBundle,
    remBundle,
    taskAnalytics,
    importJobs,
    discResultsRes,
    discSourcesRes,
    discReportRes,
    hackResultsRes,
    hackPartRes,
    hackReportRes,
    evResultsRes,
    evPartRes,
    evReportRes,
    ytChannelsRes,
    ytVideosRes,
    socialResultsRes,
    socialReportRes,
  ] = await Promise.all([
    listCalendarBundle(supabase, userId, {
      rangeStart: `${todayIso}T00:00:00Z`,
      rangeEnd: `${tomorrowIso}T23:59:59Z`,
    }).catch(() => null),
    listTasksBundle(supabase, userId).catch(() => null),
    listRemindersBundle(supabase, userId, { status: "active" }).catch(() => null),
    getProductivityAnalytics(supabase, userId, 7).catch(() => null),
    listSmartImportJobs(supabase, userId).catch(() => []),
    supabase
      .from("discovery_results")
      .select("id, publication_gate, eligibility_status, change_classification")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .eq("is_dismissed", false)
      .limit(150),
    supabase
      .from("discovery_sources")
      .select("id, status")
      .eq("user_id", userId)
      .eq("domain_type", "internship"),
    supabase
      .from("discovery_reports")
      .select("report_date, report_payload")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("discovery_results")
      .select("id, publication_gate, eligibility_status, work_mode")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .eq("is_dismissed", false)
      .limit(150),
    supabase
      .from("hackathon_participations")
      .select("id, participation_status")
      .eq("user_id", userId),
    supabase
      .from("discovery_reports")
      .select("report_date, report_payload")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("discovery_results")
      .select("id, publication_gate, work_mode, is_paid")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .eq("is_dismissed", false)
      .limit(150),
    supabase
      .from("event_participations")
      .select("id, attendance_status")
      .eq("user_id", userId),
    supabase
      .from("discovery_reports")
      .select("report_date, report_payload")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("youtube_channels")
      .select("id, status")
      .eq("user_id", userId),
    supabase
      .from("youtube_videos_processed")
      .select("id, prefilter_status")
      .eq("user_id", userId)
      .limit(200),
    supabase
      .from("discovery_results")
      .select("id, publication_gate, fee_classification")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .eq("is_dismissed", false)
      .limit(150),
    supabase
      .from("discovery_reports")
      .select("report_date, report_payload")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const todayEvents = (calBundle?.events ?? []).filter(
    (e) =>
      e.start_date === todayIso ||
      (e.start_at && e.start_at.slice(0, 10) === todayIso)
  );
  const todayTasks = (taskBundle?.tasks ?? [])
    .filter((t) => t.status !== "completed" && (t.is_my_day || t.due_date === todayIso))
    .slice(0, 6);

  return {
    preferences,
    metrics,
    upcomingDeadlines: upcomingList.slice(0, 12),
    importantOpportunities: importantOpps.slice(0, 8),
    categoryOverview,
    pipelineCounts,
    recentActivity: (activityRes.data ?? []) as OpportunityActivityRecord[],
    recentOpportunities: nonArchived.slice(0, 8),
    categories,
    productivity: {
      todayEvents: todayEvents.slice(0, 6),
      todayTasks,
      activeReminders: (remBundle?.reminders ?? []).slice(0, 5),
      conflictsCount: calBundle?.conflicts.length ?? 0,
      weeklyFocusMinutes: taskAnalytics?.totalFocusMinutesWeek ?? 0,
      taskCompletionRate: taskAnalytics?.completionRate ?? 0,
      overdueTaskCount: taskAnalytics?.overdueCount ?? 0,
    },
    aiOverview: {
      officiallyVerifiedCount: nonArchived.filter(
        (o) => o.verification_status === "officially_verified"
      ).length,
      partiallyVerifiedCount: nonArchived.filter(
        (o) => o.verification_status === "partially_verified"
      ).length,
      unverifiedCount: nonArchived.filter(
        (o) => o.verification_status === "unverified"
      ).length,
      eligibleCount: nonArchived.filter(
        (o) => o.eligibility_status === "eligible"
      ).length,
      potentiallyEligibleCount: nonArchived.filter(
        (o) => o.eligibility_status === "potentially_eligible"
      ).length,
      pendingImportJobs: importJobs.filter(
        (j) => j.status === "awaiting_review" || j.status === "processing"
      ).length,
      recentImports: importJobs.slice(0, 4).map((j) => ({
        id: j.id,
        input_type: j.input_type,
        status: j.status,
        title:
          j.items?.[0]?.title ??
          j.source_url ??
          j.attachment_name ??
          "Text Import",
        created_at: j.created_at,
      })),
    },
    internshipOverview: {
      newlyDiscovered: (discResultsRes?.data ?? []).filter(
        (r) =>
          r.change_classification === "newly_discovered" ||
          r.change_classification === "newly_posted"
      ).length,
      eligibleCount: (discResultsRes?.data ?? []).filter(
        (r) => r.eligibility_status === "eligible"
      ).length,
      activeSources: (discSourcesRes?.data ?? []).filter(
        (s) => s.status !== "paused"
      ).length,
      latestReportSummary:
        (
          discReportRes?.data?.report_payload as
            | { summary?: string }
            | null
            | undefined
        )?.summary ?? null,
      latestReportDate: discReportRes?.data?.report_date ?? null,
    },
    hackathonOverview: {
      verifiedOpen: (hackResultsRes?.data ?? []).filter(
        (r) => r.publication_gate === "verified_open"
      ).length,
      eligibleCount: (hackResultsRes?.data ?? []).filter(
        (r) => r.eligibility_status === "eligible"
      ).length,
      nearbyCount: (hackResultsRes?.data ?? []).filter(
        (r) => r.work_mode === "offline" || r.work_mode === "hybrid"
      ).length,
      activeParticipations: (hackPartRes?.data ?? []).filter(
        (p) => !["completed", "withdrawn", "archived", "not_selected"].includes(p.participation_status as string)
      ).length,
      latestReportSummary:
        (
          hackReportRes?.data?.report_payload as
            | { summary?: string }
            | null
            | undefined
        )?.summary ?? null,
      latestReportDate: hackReportRes?.data?.report_date ?? null,
    },
    eventOverview: {
      verifiedOpen: (evResultsRes?.data ?? []).filter(
        (r) => r.publication_gate === "verified_open"
      ).length,
      nearbyCount: (evResultsRes?.data ?? []).filter(
        (r) => r.work_mode === "offline" || r.work_mode === "hybrid"
      ).length,
      freeCount: (evResultsRes?.data ?? []).filter(
        (r) => r.is_paid === false
      ).length,
      registeredCount: (evPartRes?.data ?? []).filter((p) =>
        ["registered", "approval_pending", "approved", "attending"].includes(
          p.attendance_status as string
        )
      ).length,
      latestReportSummary:
        (
          evReportRes?.data?.report_payload as
            | { summary?: string }
            | null
            | undefined
        )?.summary ?? null,
      latestReportDate: evReportRes?.data?.report_date ?? null,
    },
    socialOverview: {
      activeChannels: (ytChannelsRes?.data ?? []).filter(
        (c) => c.status === "active"
      ).length,
      videosSkippedPrefilter: (ytVideosRes?.data ?? []).filter(
        (v) => v.prefilter_status === "skipped_irrelevant"
      ).length,
      verifiedSocialLeads: (socialResultsRes?.data ?? []).filter(
        (r) =>
          (r.publication_gate === "verified_open" ||
            r.publication_gate === "upcoming") &&
          r.fee_classification !== "mandatory_paid"
      ).length,
      needsReviewCount: (socialResultsRes?.data ?? []).filter(
        (r) =>
          r.publication_gate === "review_queue" ||
          r.publication_gate === "suspicious"
      ).length,
      latestReportSummary:
        (
          socialReportRes?.data?.report_payload as
            | { summary?: string }
            | null
            | undefined
        )?.summary ?? null,
      latestReportDate: socialReportRes?.data?.report_date ?? null,
    },
  };
}
