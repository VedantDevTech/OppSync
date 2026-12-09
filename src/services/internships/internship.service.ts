import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { SUGGESTED_WATCHLIST_COMPANIES } from "@/lib/constants/internships";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import { ensureUserCategories } from "@/services/category-tag.service";
import { createOpportunity } from "@/services/opportunity.service";
import { createReminder } from "@/services/reminder.service";
import { createTask } from "@/services/task.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type {
  ApplicationReferralRecord,
  DiscoveryAgentRecord,
  DiscoveryReportRecord,
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  FollowedOrganizationRecord,
  InternshipSearchPreferencesRecord,
  SourceScanRunRecord,
} from "@/types/internships";
import type { OpportunityRecord } from "@/types/opportunities";

export async function getOrCreateInternshipSearchPrefs(
  supabase: SupabaseClient,
  userId: string
): Promise<InternshipSearchPreferencesRecord> {
  const { data } = await supabase
    .from("internship_search_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) return data as InternshipSearchPreferencesRecord;

  const { data: career } = await supabase
    .from("career_profiles")
    .select("career_interests")
    .eq("user_id", userId)
    .maybeSingle();

  const { data: inserted } = await supabase
    .from("internship_search_preferences")
    .upsert(
      {
        user_id: userId,
        preferred_roles: (career?.career_interests as string[] | undefined) ?? [
          "Software Engineering",
        ],
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  return (inserted ?? {
    user_id: userId,
    preferred_roles: ["Software Engineering"],
    preferred_locations: [],
    preferred_cities: [],
    preferred_countries: [],
    allow_remote: true,
    allow_hybrid: true,
    allow_onsite: true,
    willing_to_relocate: false,
    work_authorization: null,
    paid_only: false,
    min_stipend_numeric: null,
    preferred_duration: null,
    availability_start: null,
    availability_end: null,
    full_time_available: true,
    part_time_available: false,
    notify_mode: "daily_digest",
    notify_eligible_only: true,
    min_relevance_threshold: 40,
  }) as InternshipSearchPreferencesRecord;
}

export async function getInternshipWorkspaceBundle(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  metrics: {
    newlyDiscovered: number;
    verifiedOpen: number;
    eligible: number;
    potentiallyEligible: number;
    needsReview: number;
    closingSoon: number;
    activeSources: number;
    applicationsSubmitted: number;
    upcomingAssessments: number;
    upcomingInterviews: number;
  };
  results: DiscoveryResultRecord[];
  sources: DiscoverySourceRecord[];
  agents: DiscoveryAgentRecord[];
  watchlist: FollowedOrganizationRecord[];
  searchPreferences: InternshipSearchPreferencesRecord;
  internshipApplications: OpportunityRecord[];
  referrals: ApplicationReferralRecord[];
  scanRuns: SourceScanRunRecord[];
  latestReport: DiscoveryReportRecord | null;
  suggestedCompanies: typeof SUGGESTED_WATCHLIST_COMPANIES;
}> {
  const [
    resultsRes,
    sourcesRes,
    agentsRes,
    watchlistRes,
    searchPrefs,
    oppsRes,
    referralsRes,
    scansRes,
    reportRes,
  ] = await Promise.all([
    supabase
      .from("discovery_results")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .eq("is_dismissed", false)
      .order("relevance_score", { ascending: false, nullsFirst: false })
      .order("discovered_at", { ascending: false })
      .limit(150),
    supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .order("created_at", { ascending: false }),
    supabase
      .from("discovery_agents")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .order("created_at", { ascending: false }),
    supabase
      .from("followed_organizations")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    getOrCreateInternshipSearchPrefs(supabase, userId),
    supabase
      .from("opportunities")
      .select("*, opportunity_categories(name, slug, color)")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .eq("is_archived", false)
      .order("updated_at", { ascending: false })
      .limit(120),
    supabase
      .from("application_referrals")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("source_scan_runs")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .order("started_at", { ascending: false })
      .limit(25),
    supabase
      .from("discovery_reports")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const results = (resultsRes.data ?? []) as DiscoveryResultRecord[];
  const sources = (sourcesRes.data ?? []) as DiscoverySourceRecord[];
  const allOpps = (oppsRes.data ?? []) as Array<
    OpportunityRecord & {
      opportunity_categories?: { slug?: string; name?: string } | null;
    }
  >;

  const internshipApps = allOpps.filter((o) => {
    const slug = o.opportunity_categories?.slug ?? "";
    const sub = (o.subcategory ?? "").toLowerCase();
    const title = o.title.toLowerCase();
    return (
      slug === "internships" ||
      sub.includes("intern") ||
      title.includes("intern")
    );
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const in7DaysIso = new Date(Date.now() + 7 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const metrics = {
    newlyDiscovered: results.filter(
      (r) =>
        r.change_classification === "newly_discovered" ||
        r.change_classification === "newly_posted"
    ).length,
    verifiedOpen: results.filter((r) => r.publication_gate === "verified_open")
      .length,
    eligible: results.filter((r) => r.eligibility_status === "eligible").length,
    potentiallyEligible: results.filter(
      (r) => r.eligibility_status === "potentially_eligible"
    ).length,
    needsReview: results.filter((r) => r.publication_gate === "review_queue")
      .length,
    closingSoon: results.filter(
      (r) =>
        Boolean(r.deadline_date) &&
        r.deadline_date! >= todayIso &&
        r.deadline_date! <= in7DaysIso
    ).length,
    activeSources: sources.filter(
      (s) => s.status !== "paused" && s.status !== "failed"
    ).length,
    applicationsSubmitted: internshipApps.filter((o) =>
      [
        "applied",
        "assessment",
        "interview",
        "shortlisted",
        "selected",
      ].includes(o.application_status)
    ).length,
    upcomingAssessments: internshipApps.filter(
      (o) =>
        o.application_status === "assessment" ||
        Boolean(o.assessment_date && o.assessment_date >= todayIso)
    ).length,
    upcomingInterviews: internshipApps.filter(
      (o) =>
        o.application_status === "interview" ||
        Boolean(o.interview_date && o.interview_date >= todayIso)
    ).length,
  };

  return {
    metrics,
    results,
    sources,
    agents: (agentsRes.data ?? []) as DiscoveryAgentRecord[],
    watchlist: (watchlistRes.data ?? []) as FollowedOrganizationRecord[],
    searchPreferences: searchPrefs,
    internshipApplications: internshipApps,
    referrals: (referralsRes.data ?? []) as ApplicationReferralRecord[],
    scanRuns: (scansRes.data ?? []) as SourceScanRunRecord[],
    latestReport: (reportRes.data as DiscoveryReportRecord | null) ?? null,
    suggestedCompanies: SUGGESTED_WATCHLIST_COMPANIES,
  };
}

export async function generateAndSaveInternshipDailyReport(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscoveryReportRecord> {
  const bundle = await getInternshipWorkspaceBundle(supabase, userId);
  const todayIso = new Date().toISOString().slice(0, 10);

  const succeededScans = bundle.scanRuns.filter(
    (s) => s.status === "completed" || s.status === "limited"
  ).length;
  const failedScans = bundle.scanRuns.filter((s) => s.status === "failed").length;

  const { count: changesCount } = await supabase
    .from("discovery_change_history")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("detected_at", `${todayIso}T00:00:00Z`);

  const summary =
    bundle.results.length === 0
      ? "No new internships were discovered yet. Add a career source or run Autonomous Discovery."
      : `${bundle.metrics.verifiedOpen} verified open internship(s) and ${bundle.metrics.eligible} eligible matches tracked across ${bundle.metrics.activeSources} active sources.`;

  const recommendations: string[] = [];
  if (bundle.metrics.closingSoon > 0) {
    recommendations.push(
      `Review ${bundle.metrics.closingSoon} internship(s) closing within 7 days.`
    );
  }
  if (bundle.metrics.needsReview > 0) {
    recommendations.push(
      `Verify ${bundle.metrics.needsReview} listing(s) in Review Queue before applying.`
    );
  }
  if (bundle.metrics.activeSources === 0) {
    recommendations.push(
      "Add at least one target company career website in My Career Sources."
    );
  }

  const { data, error } = await supabase
    .from("discovery_reports")
    .insert({
      user_id: userId,
      domain_type: "internship",
      report_date: todayIso,
      sources_scanned: bundle.scanRuns.length,
      sources_succeeded: succeededScans,
      sources_failed: failedScans,
      new_count: bundle.metrics.newlyDiscovered,
      verified_open_count: bundle.metrics.verifiedOpen,
      eligible_count: bundle.metrics.eligible,
      deadline_changes_count: changesCount ?? 0,
      report_payload: {
        summary,
        recommendations,
      },
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save discovery report.");
  }
  return data as DiscoveryReportRecord;
}

export async function promoteDiscoveryResultToCanonicalOpportunity(
  supabase: SupabaseClient,
  userId: string,
  resultId: string,
  opts: {
    important?: boolean;
    applicationStatus?: "saved" | "preparing" | "interested";
    syncCalendar?: boolean;
    createReminder?: boolean;
    createPrepTasks?: boolean;
  } = {}
): Promise<{ opportunityId: string }> {
  const { data: row } = await supabase
    .from("discovery_results")
    .select("*")
    .eq("id", resultId)
    .eq("user_id", userId)
    .single();

  if (!row) throw new Error("Discovery result not found.");
  const r = row as DiscoveryResultRecord;

  let oppId = r.saved_opportunity_id;
  if (!oppId) {
    const categories = await ensureUserCategories(supabase, userId);
    const internCat =
      categories.find((c) => c.slug === "internships") ?? categories[0];

    const ext = r.extracted_details as Partial<ExtractedOpportunityCandidate>;
    const created = await createOpportunity(supabase, userId, {
      title: r.title,
      organization: r.company_name,
      organization_logo_url: null,
      category_id: internCat?.id ?? null,
      subcategory: r.role_category ?? "Internship",
      short_description: r.short_summary,
      detailed_description: ext.detailedDescription ?? null,
      official_website_url: sanitizeExternalUrl(ext.officialWebsite ?? null),
      application_url: sanitizeExternalUrl(r.application_url ?? r.canonical_url),
      source_url: sanitizeExternalUrl(r.canonical_url),
      discovery_source: "Internship Tracker",
      discovery_method: "autonomous",
      required_skills: ext.eligibility?.requiredSkills ?? [],
      preferred_skills: ext.eligibility?.preferredSkills ?? [],
      eligibility_status: r.eligibility_status,
      deadline_date: r.deadline_date,
      deadline_at: r.deadline_at,
      deadline_precision: r.deadline_precision,
      timezone: "UTC",
      stipend_text: r.stipend_text,
      duration_text: r.duration_text,
      location_text: r.location_text,
      participation_mode: r.work_mode,
      priority:
        r.eligibility_status === "eligible" || opts.important ? "high" : "medium",
      application_status: opts.applicationStatus ?? "saved",
      registration_status: r.registration_status,
      external_listing_id: r.external_listing_id,
      bookmark: Boolean(opts.important),
      pin: Boolean(opts.important),
      allow_duplicate: true,
      custom_fields: {},
      tag_ids: [],
      additional_events: [],
    });

    oppId = created.id;

    await supabase
      .from("opportunities")
      .update({
        verification_status: r.verification_status,
        eligibility_reasoning: r.eligibility_reasons,
        skill_match_details: r.skill_match,
        relevance_score: r.relevance_score,
        ai_summary: r.short_summary,
        last_verified_at: r.last_verified_at,
      })
      .eq("id", oppId);

    await supabase
      .from("discovery_results")
      .update({ saved_opportunity_id: oppId })
      .eq("id", r.id);
  }

  if (opts.syncCalendar) {
    await syncOpportunityToCalendar(supabase, userId, oppId).catch(() => null);
  }

  if (opts.createReminder && r.deadline_date) {
    await createReminder(supabase, userId, {
      entityType: "opportunity",
      entityId: oppId,
      title: `Deadline: ${r.title} (${r.company_name})`,
      category: "Internship Applications",
      priority: "high",
      targetPrecision: r.deadline_precision === "datetime" ? "datetime" : "date",
      targetDate: r.deadline_date,
      targetAt: r.deadline_at,
      offsetsMinutes: [7 * 1440, 3 * 1440, 1440],
      channels: ["in_app"],
    }).catch(() => null);
  }

  if (opts.createPrepTasks) {
    const missing = (r.skill_match?.missingRequired ?? []).slice(0, 3);
    await createTask(supabase, userId, {
      opportunityId: oppId,
      title: `Prepare for ${r.title} @ ${r.company_name}`,
      priority: "high",
      dueDate: r.deadline_date ?? new Date().toISOString().slice(0, 10),
      isMyDay: true,
      estimatedMinutes: 90,
      checklists: [
        "Verify mandatory eligibility requirements on official portal",
        ...(missing.length > 0
          ? [`Revise key missing skills: ${missing.join(", ")}`]
          : []),
        "Tailor resume & submit official application",
      ],
    }).catch(() => null);
  }

  return { opportunityId: oppId };
}

const prepPlanSchema = z.object({
  summary: z.string(),
  interviewTopics: z.array(z.string()).catch([]),
  recommendedProjects: z.array(z.string()).catch([]),
  studyChecklist: z.array(z.string()).catch([]),
  realisticNote: z.string(),
});

export async function generateInternshipPrepPlanWithGemini(
  supabase: SupabaseClient,
  userId: string,
  resultId: string,
  prepWindow: string
): Promise<z.infer<typeof prepPlanSchema>> {
  const { data: row } = await supabase
    .from("discovery_results")
    .select("*")
    .eq("id", resultId)
    .eq("user_id", userId)
    .single();
  if (!row) throw new Error("Discovery result not found.");
  const r = row as DiscoveryResultRecord;

  const missing = r.skill_match?.missingRequired ?? [];
  const matching = r.skill_match?.matchingRequired ?? [];

  try {
    const prompt = `Create a realistic preparation checklist for this internship within the user's available window (${wrapUntrustedSource("window", prepWindow, 50)}).
Role: ${r.title} at ${r.company_name}
Matching Skills: ${matching.join(", ") || "None confirmed"}
Missing Skills: ${missing.join(", ") || "None identified"}
Requirements Context: ${wrapUntrustedSource("summary", r.short_summary ?? "", 1000)}

Strict Honesty Rule:
- Distinguish OppSync preparation suggestions from official company rules.
- If the preparation window is short (e.g. 3 days or 1 week), prioritize high-yield interview fundamentals and resume alignment rather than falsely claiming full skill mastery.`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "internship_preparation_assistant",
      contents: prompt,
      schema: prepPlanSchema,
      preferredTier: "balanced",
    });
    return res.data;
  } catch {
    return {
      summary: `Focused ${prepWindow} preparation plan for ${r.title} at ${r.company_name}.`,
      interviewTopics: [
        "Core Data Structures & Problem Solving",
        "Projects & Architecture Walkthrough",
        ...(matching.length > 0 ? [`Deep dive: ${matching.join(", ")}`] : []),
      ],
      recommendedProjects: [
        "Highlight measurable impact & GitHub code clarity on your strongest related project",
      ],
      studyChecklist: [
        "Confirm eligibility and official submission deadline",
        ...(missing.length > 0
          ? [`Cover fundamentals of: ${missing.join(", ")}`]
          : []),
        "Run 2 timed mock interview / OA practice sets",
      ],
      realisticNote:
        "AI-generated preparation advice (not official company criteria). Focus on core clarity within your available time.",
    };
  }
}

export async function draftReferralOutreachWithGemini(
  supabase: SupabaseClient,
  userId: string,
  companyName: string,
  roleTitle: string | null,
  contactName: string
): Promise<string> {
  try {
    const schema = z.object({ draftMessage: z.string() });
    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "referral_draft",
      contents: `Write a concise, polite, genuine referral request note (under 110 words) addressed to ${contactName} at ${companyName} regarding ${roleTitle ?? "an open internship role"}. Never fabricate credentials.`,
      schema,
      preferredTier: "fast",
    });
    return res.data.draftMessage;
  } catch {
    return `Hi ${contactName},\n\nI noticed the ${roleTitle ?? "internship"} opening at ${companyName} and was very interested in the team's work. If you are comfortable reviewing my resume, I would appreciate any advice or a referral link when you have a moment.\n\nThank you for your time!`;
  }
}
