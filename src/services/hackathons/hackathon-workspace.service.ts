import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_SUBMISSION_CHECKLIST,
  SUGGESTED_FLAGSHIP_COMPETITIONS,
  SUGGESTED_HACKATHON_PLATFORMS,
} from "@/lib/constants/hackathons";
import { computeDiscoveryResultCounts } from "@/services/discovery/unified-pipeline.service";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import { ensureUserCategories } from "@/services/category-tag.service";
import { createOpportunity } from "@/services/opportunity.service";
import { createReminder } from "@/services/reminder.service";
import { createTask } from "@/services/task.service";
import {
  analyzeTeamSkillGap,
  assessParticipationFeasibility,
  generateHackathonPrepPlanWithGemini,
} from "@/services/hackathons/hackathon-intelligence.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type {
  CompetitionEditionRecord,
  FlagshipCompetitionRecord,
  HackathonIdeaRecord,
  HackathonParticipationRecord,
  HackathonParticipationStatus,
  HackathonPreferencesRecord,
  HackathonProblemStatementRecord,
  HackathonRoundRecord,
  HackathonSubmissionRecord,
  HackathonTeamMemberRecord,
  HackathonTeamRecord,
} from "@/types/hackathons";
import type {
  DiscoveryAgentRecord,
  DiscoveryReportRecord,
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  SourceScanRunRecord,
} from "@/types/internships";

export async function getOrCreateHackathonPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<HackathonPreferencesRecord> {
  const { data } = await supabase
    .from("hackathon_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) return data as HackathonPreferencesRecord;

  const [{ data: profile }, { data: career }] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("city, country")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("career_profiles")
      .select("career_interests")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const { data: inserted } = await supabase
    .from("hackathon_preferences")
    .upsert(
      {
        user_id: userId,
        current_city: (profile?.city as string | null) ?? null,
        preferred_cities: profile?.city ? [profile.city as string] : [],
        preferred_countries: profile?.country ? [profile.country as string] : [],
        preferred_themes:
          (career?.career_interests as string[] | undefined) ?? [
            "Artificial Intelligence",
            "Cloud Computing",
          ],
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  return (inserted ?? {
    user_id: userId,
    current_city: null,
    preferred_cities: [],
    preferred_states: [],
    preferred_countries: [],
    max_travel_distance_km: 150,
    willing_to_travel: false,
    travel_budget: null,
    accommodation_required: false,
    allow_online: true,
    allow_offline: true,
    allow_hybrid: true,
    free_only: false,
    include_national_flagship_outside_radius: true,
    preferred_themes: ["Artificial Intelligence", "Cloud Computing"],
    preferred_domains: [],
    min_team_size: 1,
    max_team_size: 4,
    notify_mode: "daily_digest",
    notify_flagship: true,
    notify_nearby: true,
    notify_corporate: true,
    notify_university: true,
    notify_eligible_only: true,
    notify_deadline_extensions: true,
    min_relevance_threshold: 35,
  }) as HackathonPreferencesRecord;
}

export async function getHackathonWorkspaceBundle(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  metrics: {
    newlyDiscovered: number;
    verifiedOpen: number;
    eligible: number;
    corporateCount: number;
    universityCount: number;
    nearbyCount: number;
    closingSoon: number;
    activeSources: number;
    registeredCount: number;
    upcomingSubmissions: number;
    upcomingRounds: number;
    activePrepCount: number;
  };
  results: DiscoveryResultRecord[];
  sources: DiscoverySourceRecord[];
  agents: DiscoveryAgentRecord[];
  flagships: FlagshipCompetitionRecord[];
  editions: CompetitionEditionRecord[];
  participations: HackathonParticipationRecord[];
  problemStatements: HackathonProblemStatementRecord[];
  ideas: HackathonIdeaRecord[];
  preferences: HackathonPreferencesRecord;
  scanRuns: SourceScanRunRecord[];
  latestReport: DiscoveryReportRecord | null;
  suggestedFlagships: typeof SUGGESTED_FLAGSHIP_COMPETITIONS;
  suggestedPlatforms: typeof SUGGESTED_HACKATHON_PLATFORMS;
}> {
  const [
    resultsRes,
    sourcesRes,
    agentsRes,
    flagshipsRes,
    editionsRes,
    participationsRes,
    teamsRes,
    membersRes,
    roundsRes,
    submissionsRes,
    psRes,
    ideasRes,
    prefs,
    scansRes,
    reportRes,
  ] = await Promise.all([
    supabase
      .from("discovery_results")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .eq("is_dismissed", false)
      .order("relevance_score", { ascending: false, nullsFirst: false })
      .order("discovered_at", { ascending: false })
      .limit(150),
    supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .order("created_at", { ascending: false }),
    supabase
      .from("discovery_agents")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .order("created_at", { ascending: false }),
    supabase
      .from("flagship_competitions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("competition_editions")
      .select("*")
      .eq("user_id", userId)
      .order("edition_year", { ascending: false, nullsFirst: false }),
    supabase
      .from("hackathon_participations")
      .select(
        "*, opportunity:opportunities(id, title, organization, deadline_date, application_url, priority, location_text, participation_mode, prize_text)"
      )
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase.from("hackathon_teams").select("*").eq("user_id", userId),
    supabase.from("hackathon_team_members").select("*").eq("user_id", userId),
    supabase
      .from("hackathon_rounds")
      .select("*")
      .eq("user_id", userId)
      .order("round_order", { ascending: true }),
    supabase
      .from("hackathon_submissions")
      .select("*")
      .eq("user_id", userId)
      .order("version_number", { ascending: false }),
    supabase
      .from("hackathon_problem_statements")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("hackathon_ideas")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    getOrCreateHackathonPreferences(supabase, userId),
    supabase
      .from("source_scan_runs")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .order("started_at", { ascending: false })
      .limit(25),
    supabase
      .from("discovery_reports")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const results = (resultsRes.data ?? []) as DiscoveryResultRecord[];
  const sources = (sourcesRes.data ?? []) as DiscoverySourceRecord[];
  const editions = (editionsRes.data ?? []) as CompetitionEditionRecord[];
  const flagships = ((flagshipsRes.data ?? []) as FlagshipCompetitionRecord[]).map(
    (f) => ({
      ...f,
      editions: editions.filter((e) => e.flagship_competition_id === f.id),
    })
  );

  const teams = (teamsRes.data ?? []) as HackathonTeamRecord[];
  const members = (membersRes.data ?? []) as HackathonTeamMemberRecord[];
  const rounds = (roundsRes.data ?? []) as HackathonRoundRecord[];
  const submissions = (submissionsRes.data ?? []) as HackathonSubmissionRecord[];

  const participations = (
    (participationsRes.data ?? []) as HackathonParticipationRecord[]
  ).map((p) => {
    const team = teams.find((t) => t.participation_id === p.id) ?? null;
    return {
      ...p,
      team: team
        ? { ...team, members: members.filter((m) => m.team_id === team.id) }
        : null,
      rounds: rounds.filter((r) => r.participation_id === p.id),
      submissions: submissions.filter((s) => s.participation_id === p.id),
    };
  });

  const userCities = [
    prefs.current_city,
    ...prefs.preferred_cities,
    ...prefs.preferred_states,
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.toLowerCase());

  const corporateCount = results.filter((r) => {
    const fg = (r.extracted_details as { focusCategory?: string })?.focusCategory;
    return (
      fg === "corporate" ||
      /microsoft|google|aws|nvidia|ey|kpit|flipkart|salesforce|ibm|adobe|intel|tata|walmart/i.test(
        `${r.company_name} ${r.title}`
      )
    );
  }).length;

  const universityCount = results.filter((r) => {
    const fg = (r.extracted_details as { focusCategory?: string })?.focusCategory;
    return (
      fg === "university" ||
      /\b(iit|nit|iiit|bits|iisc|vit|techfest|shaastra|university|college)\b/i.test(
        `${r.company_name} ${r.title} ${r.canonical_url}`
      )
    );
  }).length;

  const nearbyCount = results.filter((r) => {
    if (r.work_mode === "offline" || r.work_mode === "hybrid") {
      if (userCities.length === 0) return true;
      const loc = (r.location_text ?? "").toLowerCase();
      return userCities.some((c) => loc.includes(c));
    }
    return false;
  }).length;

  const closingSoon = results.filter((r) => {
    if (!r.deadline_date) return false;
    const analysis = analyzeDeadline(r, "UTC");
    return analysis.daysRemaining !== null && analysis.daysRemaining >= 0 && analysis.daysRemaining <= 7;
  }).length;

  const todayIso = new Date().toISOString().slice(0, 10);

  const unifiedCounts = computeDiscoveryResultCounts(results);

  return {
    metrics: {
      newlyDiscovered: results.filter(
        (r) =>
          r.change_classification === "newly_discovered" ||
          r.change_classification === "newly_posted"
      ).length,
      verifiedOpen: unifiedCounts.verifiedOpen,
      eligible: unifiedCounts.confirmedEligibleOpen,
      corporateCount,
      universityCount,
      nearbyCount,
      closingSoon,
      activeSources: sources.filter((s) => s.status !== "paused").length,
      registeredCount: participations.filter((p) =>
        [
          "registered",
          "ps_selected",
          "idea_pending",
          "idea_submitted",
          "prototype_in_progress",
          "prototype_submitted",
          "under_evaluation",
          "shortlisted",
          "round_qualified",
          "finalist",
        ].includes(p.participation_status)
      ).length,
      upcomingSubmissions: rounds.filter(
        (r) => r.deadline_date && r.deadline_date >= todayIso && r.status !== "completed"
      ).length,
      upcomingRounds: rounds.filter((r) => r.status === "upcoming" || r.status === "in_progress").length,
      activePrepCount: participations.filter((p) =>
        ["preparing", "team_formation", "ps_selected", "prototype_in_progress"].includes(
          p.participation_status
        )
      ).length,
    },
    results,
    sources,
    agents: (agentsRes.data ?? []) as DiscoveryAgentRecord[],
    flagships,
    editions,
    participations,
    problemStatements: (psRes.data ?? []) as HackathonProblemStatementRecord[],
    ideas: (ideasRes.data ?? []) as HackathonIdeaRecord[],
    preferences: prefs,
    scanRuns: (scansRes.data ?? []) as SourceScanRunRecord[],
    latestReport: (reportRes.data as DiscoveryReportRecord | null) ?? null,
    suggestedFlagships: SUGGESTED_FLAGSHIP_COMPETITIONS,
    suggestedPlatforms: SUGGESTED_HACKATHON_PLATFORMS,
  };
}

export async function promoteHackathonResultToCanonicalOpportunity(
  supabase: SupabaseClient,
  userId: string,
  resultId: string,
  opts: {
    important?: boolean;
    participationStatus?: HackathonParticipationStatus;
    syncCalendar?: boolean;
    createReminder?: boolean;
  } = {}
): Promise<{ opportunityId: string; participationId: string }> {
  const { data: row } = await supabase
    .from("discovery_results")
    .select("*")
    .eq("id", resultId)
    .eq("user_id", userId)
    .single();

  if (!row) throw new Error("Hackathon discovery result not found.");
  const r = row as DiscoveryResultRecord;
  let oppId = r.saved_opportunity_id;
  const ext = r.extracted_details as Partial<ExtractedOpportunityCandidate>;

  if (!oppId) {
    const categories = await ensureUserCategories(supabase, userId);
    const hackCat =
      categories.find((c) => c.slug === "hackathons") ?? categories[0];

    const created = await createOpportunity(supabase, userId, {
      title: r.title,
      organization: r.company_name,
      organization_logo_url: null,
      category_id: hackCat?.id ?? null,
      subcategory: r.role_category ?? "Hackathon",
      short_description: r.short_summary,
      detailed_description: ext.detailedDescription ?? null,
      official_website_url: sanitizeExternalUrl(ext.officialWebsite ?? null),
      application_url: sanitizeExternalUrl(r.application_url ?? r.canonical_url),
      source_url: sanitizeExternalUrl(r.canonical_url),
      discovery_source: "Hackathon Tracker",
      discovery_method: "autonomous",
      required_skills: ext.eligibility?.requiredSkills ?? [],
      preferred_skills: ext.eligibility?.preferredSkills ?? [],
      eligibility_status: r.eligibility_status,
      deadline_date: r.deadline_date,
      deadline_at: r.deadline_at,
      deadline_precision: r.deadline_precision,
      timezone: "UTC",
      prize_text: r.stipend_text,
      team_size_text: ext.teamSize ?? null,
      location_text: r.location_text,
      participation_mode: r.work_mode,
      priority:
        r.eligibility_status === "eligible" || opts.important ? "high" : "medium",
      application_status:
        opts.participationStatus === "registered" ? "applied" : "saved",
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

  const feas = assessParticipationFeasibility({
    deadlineDate: r.deadline_date,
    participationMode: r.work_mode,
    teamCount: 1,
    requiredMinTeam: 1,
    hasScheduleConflict: false,
    willingToTravel: false,
  });

  const { data: partRow, error: partErr } = await supabase
    .from("hackathon_participations")
    .upsert(
      {
        user_id: userId,
        opportunity_id: oppId,
        discovery_result_id: r.id,
        participation_status: opts.participationStatus ?? "interested",
        participation_mode: r.work_mode,
        feasibility_status: feas.status,
        feasibility_notes: feas.note,
      },
      { onConflict: "user_id,opportunity_id" }
    )
    .select("id")
    .single();

  if (partErr || !partRow) {
    throw new Error(partErr?.message ?? "Failed to create participation record.");
  }

  if (opts.syncCalendar) {
    await syncOpportunityToCalendar(supabase, userId, oppId).catch(() => null);
  }

  if (opts.createReminder && r.deadline_date) {
    await createReminder(supabase, userId, {
      entityType: "opportunity",
      entityId: oppId,
      title: `Deadline: ${r.title} (${r.company_name})`,
      category: "Hackathon Deadlines",
      priority: "high",
      targetPrecision: r.deadline_precision === "datetime" ? "datetime" : "date",
      targetDate: r.deadline_date,
      targetAt: r.deadline_at,
      offsetsMinutes: [7 * 1440, 3 * 1440, 1440],
      channels: ["in_app"],
    }).catch(() => null);
  }

  return { opportunityId: oppId, participationId: partRow.id as string };
}

export async function applyHackathonParticipationAction(
  supabase: SupabaseClient,
  userId: string,
  participationId: string,
  payload: Record<string, unknown>
): Promise<{ data: unknown }> {
  const { data: pRow } = await supabase
    .from("hackathon_participations")
    .select(
      "*, opportunity:opportunities(id, title, organization, deadline_date)"
    )
    .eq("id", participationId)
    .eq("user_id", userId)
    .single();

  if (!pRow) throw new Error("Participation record not found.");
  const part = pRow as HackathonParticipationRecord;
  const action = String(payload.action);

  if (action === "update_status" && typeof payload.participationStatus === "string") {
    const nextStatus = payload.participationStatus as HackathonParticipationStatus;
    await supabase
      .from("hackathon_participations")
      .update({
        participation_status: nextStatus,
        selected_ps_id:
          payload.selectedPsId !== undefined
            ? (payload.selectedPsId as string | null)
            : part.selected_ps_id,
      })
      .eq("id", part.id);

    await supabase.from("hackathon_participation_history").insert({
      user_id: userId,
      participation_id: part.id,
      previous_status: part.participation_status,
      new_status: nextStatus,
      note: (payload.statusNote as string | undefined) ?? null,
    });
    return { data: { updated: true, participationStatus: nextStatus } };
  }

  if (action === "update_outcome") {
    await supabase
      .from("hackathon_participations")
      .update({
        outcome_rank: (payload.outcomeRank as string | null) ?? part.outcome_rank,
        prize_received: (payload.prizeReceived as string | null) ?? part.prize_received,
        official_result_url:
          (payload.officialResultUrl as string | null) ?? part.official_result_url,
        personal_contribution:
          (payload.personalContribution as string | null) ?? part.personal_contribution,
        project_title: (payload.projectTitle as string | null) ?? part.project_title,
        project_description:
          (payload.projectDescription as string | null) ?? part.project_description,
        tech_stack: Array.isArray(payload.techStack)
          ? (payload.techStack as string[])
          : part.tech_stack,
      })
      .eq("id", part.id);
    return { data: { outcomeSaved: true } };
  }

  if (action === "generate_prep_plan") {
    const plan = await generateHackathonPrepPlanWithGemini(supabase, userId, {
      title: part.opportunity?.title ?? "Hackathon",
      deadlineDate: part.opportunity?.deadline_date ?? null,
      teamSizeCount: 1,
      problemTitle: part.project_title,
    });
    await supabase
      .from("hackathon_participations")
      .update({ prep_plan: plan })
      .eq("id", part.id);
    return { data: { prepPlan: plan } };
  }

  if (action === "approve_prep_tasks" && Array.isArray(payload.approvedTasks)) {
    const createdTaskIds: string[] = [];
    for (const t of payload.approvedTasks as Array<{
      title: string;
      dueDate?: string | null;
      priority: "critical" | "high" | "medium" | "normal" | "low";
    }>) {
      const task = await createTask(supabase, userId, {
        title: `${part.opportunity?.title ?? "Hackathon"}: ${t.title}`,
        opportunityId: part.opportunity_id,
        dueDate: t.dueDate ?? part.opportunity?.deadline_date ?? null,
        priority: t.priority,
        tags: ["Hackathon Prep"],
        isMyDay: false,
      });
      createdTaskIds.push(task.id);
    }
    return { data: { createdTasks: createdTaskIds.length } };
  }

  if (action === "save_team") {
    const { data: team, error } = await supabase
      .from("hackathon_teams")
      .upsert(
        {
          user_id: userId,
          participation_id: part.id,
          team_name: String(payload.teamName || "My Team"),
          leader_name: (payload.leaderName as string | null) ?? null,
          required_min_size: Number(payload.requiredMinSize ?? 1),
          required_max_size: Number(payload.requiredMaxSize ?? 4),
          formation_deadline: (payload.formationDeadline as string | null) ?? null,
          notes: (payload.notes as string | null) ?? null,
        },
        { onConflict: "participation_id" }
      )
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: team };
  }

  if (action === "add_team_member") {
    const { data: existingTeam } = await supabase
      .from("hackathon_teams")
      .select("*")
      .eq("participation_id", part.id)
      .maybeSingle();

    const teamId = existingTeam?.id
      ? (existingTeam.id as string)
      : (
          await supabase
            .from("hackathon_teams")
            .insert({
              user_id: userId,
              participation_id: part.id,
              team_name: String(payload.teamName || `${part.opportunity?.title ?? "Hackathon"} Team`),
            })
            .select("id")
            .single()
        ).data?.id;

    const { data: member, error } = await supabase
      .from("hackathon_team_members")
      .insert({
        user_id: userId,
        team_id: teamId,
        member_name: String(payload.memberName),
        role_name: String(payload.memberRole || "Developer"),
        skills: Array.isArray(payload.memberSkills) ? payload.memberSkills : [],
        responsibility: (payload.memberResponsibility as string | null) ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    const { data: members } = await supabase
      .from("hackathon_team_members")
      .select("*")
      .eq("team_id", teamId);
    const gap = analyzeTeamSkillGap({
      team: (existingTeam as HackathonTeamRecord | null) ?? null,
      members: (members ?? []) as HackathonTeamMemberRecord[],
      requiredTechnologies: part.tech_stack,
    });
    return { data: { member, skillGap: gap } };
  }

  if (action === "delete_team_member" && typeof payload.memberId === "string") {
    await supabase
      .from("hackathon_team_members")
      .delete()
      .eq("id", payload.memberId)
      .eq("user_id", userId);
    return { data: { deleted: true } };
  }

  if (action === "upsert_round") {
    const { data: round, error } = await supabase
      .from("hackathon_rounds")
      .upsert(
        {
          id: (payload.roundId as string | undefined) ?? undefined,
          user_id: userId,
          participation_id: part.id,
          round_order: Number(payload.roundOrder ?? 1),
          title: String(payload.roundTitle || "Submission Round"),
          start_date: (payload.roundStartDate as string | null) ?? null,
          deadline_date: (payload.roundDeadlineDate as string | null) ?? null,
          submission_requirements:
            (payload.submissionRequirements as string | null) ?? null,
          status: (payload.roundStatus as string) ?? "upcoming",
          notes: (payload.notes as string | null) ?? null,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: round };
  }

  if (action === "save_submission") {
    const checklist = Array.isArray(payload.checklist) && payload.checklist.length > 0
      ? (payload.checklist as Array<{ id: string; label: string; completed: boolean }>)
      : DEFAULT_SUBMISSION_CHECKLIST;
    const completedCount = checklist.filter((i) => i.completed).length;
    const completionPct = Math.round((completedCount / checklist.length) * 100);

    const { data: existingSubs } = await supabase
      .from("hackathon_submissions")
      .select("version_number")
      .eq("participation_id", part.id)
      .order("version_number", { ascending: false })
      .limit(1);

    const nextVer = ((existingSubs?.[0]?.version_number as number | undefined) ?? 0) + 1;
    const { data: sub, error } = await supabase
      .from("hackathon_submissions")
      .insert({
        user_id: userId,
        participation_id: part.id,
        round_id: (payload.roundId as string | null) ?? null,
        version_number: nextVer,
        problem_statement_title: part.project_title,
        idea_writeup: (payload.ideaWriteup as string | null) ?? null,
        solution_description: (payload.solutionDescription as string | null) ?? null,
        github_url: (payload.githubUrl as string | null) ?? null,
        live_demo_url: (payload.liveDemoUrl as string | null) ?? null,
        video_demo_url: (payload.videoDemoUrl as string | null) ?? null,
        presentation_url: (payload.presentationUrl as string | null) ?? null,
        diagram_url: (payload.diagramUrl as string | null) ?? null,
        doc_url: (payload.docUrl as string | null) ?? null,
        submission_ref: (payload.submissionRef as string | null) ?? null,
        checklist,
        completion_percentage: completionPct,
        notes: (payload.notes as string | null) ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: sub };
  }

  throw new Error("Unsupported participation action.");
}
