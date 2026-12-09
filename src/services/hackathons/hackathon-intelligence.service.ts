import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import type { CareerProfile } from "@/types/database";
import type {
  FeasibilityStatus,
  HackathonIdeaRecord,
  HackathonProblemStatementRecord,
  HackathonTeamMemberRecord,
  HackathonTeamRecord,
  ProblemStatementAnalysis,
} from "@/types/hackathons";
import type { DiscoveryReportRecord } from "@/types/internships";

const extractedPsSchema = z.object({
  problemStatements: z
    .array(
      z.object({
        psCode: z.string().max(40).nullable(),
        title: z.string().min(2).max(200),
        domain: z.string().max(80).nullable(),
        officialDescription: z.string().min(5).max(8000),
        targetUsers: z.string().max(400).nullable(),
        expectedSolution: z.string().max(1500).nullable(),
        deliverables: z.array(z.string().max(200)).catch([]),
        technicalConstraints: z.array(z.string().max(200)).catch([]),
        evaluationCriteria: z.array(z.string().max(200)).catch([]),
        mandatoryTechnologies: z.array(z.string().max(100)).catch([]),
        submissionInstructions: z.string().max(1000).nullable(),
      })
    )
    .catch([]),
});

const psAnalysisSchema = z.object({
  simpleExplanation: z.string().max(800),
  coreProblem: z.string().max(500),
  targetUsers: z.string().max(300),
  expectedOutcome: z.string().max(500),
  technicalRequirements: z.array(z.string().max(160)).catch([]),
  possibleApproaches: z.array(z.string().max(300)).catch([]),
  relevantExistingSkills: z.array(z.string().max(80)).catch([]),
  missingSkills: z.array(z.string().max(80)).catch([]),
  suggestedTechStack: z.array(z.string().max(80)).catch([]),
  complexityEstimate: z.enum(["low", "moderate", "high"]).catch("moderate"),
  estimatedWorkload: z.string().max(160),
  technicalRisks: z.array(z.string().max(200)).catch([]),
  dataRequirements: z.array(z.string().max(160)).catch([]),
  deploymentConsiderations: z.array(z.string().max(200)).catch([]),
});

const ideationSchema = z.object({
  title: z.string().min(3).max(160),
  summary: z.string().max(800),
  features: z.array(z.string().max(200)).catch([]),
  techStack: z.array(z.string().max(80)).catch([]),
  geminiIntegrationNotes: z.string().max(500),
  cloudArchitecture: z.string().max(500),
  mvpScope: z.string().max(500),
  roadmap: z.array(z.string().max(200)).catch([]),
  demoFlow: z.string().max(500),
  presentationOutline: z.array(z.string().max(200)).catch([]),
  technicalRisks: z.array(z.string().max(200)).catch([]),
});

const prepPlanSchema = z.object({
  summary: z.string().max(500),
  tasks: z
    .array(
      z.object({
        title: z.string().min(2).max(200),
        stage: z.string().max(80),
        priority: z.enum(["critical", "high", "medium", "normal", "low"]).catch("medium"),
      })
    )
    .max(14),
});

export async function extractProblemStatementsFromInput(
  supabase: SupabaseClient,
  userId: string,
  input: {
    opportunityId?: string | null;
    discoveryResultId?: string | null;
    psCode?: string | null;
    title?: string;
    domain?: string | null;
    officialDescription: string;
    sourceUrl?: string | null;
  }
): Promise<HackathonProblemStatementRecord[]> {
  let items: Array<z.infer<typeof extractedPsSchema>["problemStatements"][number]> = [];

  try {
    const prompt = `Extract one or more official hackathon problem statements from the source text below. Preserve original technical constraints and deliverables without inventing rules.
${wrapUntrustedSource("problem_statement_text", input.officialDescription, 14000)}`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "hackathon_problem_statement_extract",
      contents: prompt,
      schema: extractedPsSchema,
      preferredTier: "fast",
    });
    items = res.data.problemStatements;
  } catch {
    items = [
      {
        psCode: input.psCode ?? null,
        title: input.title?.trim() || "Imported Problem Statement",
        domain: input.domain ?? null,
        officialDescription: input.officialDescription,
        targetUsers: null,
        expectedSolution: null,
        deliverables: [],
        technicalConstraints: [],
        evaluationCriteria: [],
        mandatoryTechnologies: [],
        submissionInstructions: null,
      },
    ];
  }

  if (items.length === 0) {
    items = [
      {
        psCode: input.psCode ?? null,
        title: input.title?.trim() || "Imported Problem Statement",
        domain: input.domain ?? null,
        officialDescription: input.officialDescription,
        targetUsers: null,
        expectedSolution: null,
        deliverables: [],
        technicalConstraints: [],
        evaluationCriteria: [],
        mandatoryTechnologies: [],
        submissionInstructions: null,
      },
    ];
  }

  const saved: HackathonProblemStatementRecord[] = [];
  for (const ps of items.slice(0, 8)) {
    const { data, error } = await supabase
      .from("hackathon_problem_statements")
      .insert({
        user_id: userId,
        opportunity_id: input.opportunityId ?? null,
        discovery_result_id: input.discoveryResultId ?? null,
        ps_code: ps.psCode ?? input.psCode ?? null,
        title: ps.title,
        domain: ps.domain ?? input.domain ?? null,
        official_description: ps.officialDescription,
        target_users: ps.targetUsers,
        expected_solution: ps.expectedSolution,
        deliverables: ps.deliverables,
        technical_constraints: ps.technicalConstraints,
        evaluation_criteria: ps.evaluationCriteria,
        mandatory_technologies: ps.mandatoryTechnologies,
        submission_instructions: ps.submissionInstructions,
        source_url: input.sourceUrl ?? null,
      })
      .select("*")
      .single();

    if (!error && data) saved.push(data as HackathonProblemStatementRecord);
  }

  return saved;
}

export async function analyzeProblemStatementWithGemini(
  supabase: SupabaseClient,
  userId: string,
  psId: string
): Promise<HackathonProblemStatementRecord> {
  const [{ data: psRow }, { data: careerRow }] = await Promise.all([
    supabase
      .from("hackathon_problem_statements")
      .select("*")
      .eq("id", psId)
      .eq("user_id", userId)
      .single(),
    supabase
      .from("career_profiles")
      .select("existing_skills, degree")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!psRow) throw new Error("Problem statement not found.");
  const ps = psRow as HackathonProblemStatementRecord;
  const career = careerRow as Partial<CareerProfile> | null;
  const userSkills = (career?.existing_skills ?? []).map((s) => s.name);

  const prompt = `Analyze this hackathon problem statement honestly for an engineering student/developer.
Problem Title: ${ps.title}
Mandatory Technologies: ${ps.mandatory_technologies.join(", ") || "None specified"}
Constraints: ${ps.technical_constraints.join("; ") || "None specified"}
Official Description: ${wrapUntrustedSource("official_ps", ps.official_description, 6000)}
User Skills: ${userSkills.join(", ") || "Not specified"}

Note: Keep recommendations realistic and clearly distinguish AI engineering estimates from official rules.`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "hackathon_ps_analyzer",
    contents: prompt,
    schema: psAnalysisSchema,
    preferredTier: "balanced",
  });

  const analysis: ProblemStatementAnalysis = {
    ...res.data,
    aiDisclaimer:
      "AI complexity and architecture estimate — always prioritize official organizer evaluation rules.",
  };

  const { data: updated, error } = await supabase
    .from("hackathon_problem_statements")
    .update({ ai_analysis: analysis })
    .eq("id", ps.id)
    .select("*")
    .single();

  if (error || !updated) {
    throw new Error(error?.message ?? "Failed to store analysis.");
  }
  return updated as HackathonProblemStatementRecord;
}

export async function generateHackathonIdeationWithGemini(
  supabase: SupabaseClient,
  userId: string,
  params: {
    problemStatementId: string;
    participationId?: string | null;
  }
): Promise<HackathonIdeaRecord> {
  const { data: psRow } = await supabase
    .from("hackathon_problem_statements")
    .select("*")
    .eq("id", params.problemStatementId)
    .eq("user_id", userId)
    .single();

  if (!psRow) throw new Error("Problem statement not found.");
  const ps = psRow as HackathonProblemStatementRecord;

  const prompt = `Generate a practical, buildable MVP hackathon solution concept for this problem statement.
Do NOT claim global uniqueness. Focus on clean architecture, Gemini integration opportunities, MVP scope, demo flow, and realistic risks.
Problem: ${ps.title}
Description: ${wrapUntrustedSource("ps_for_ideation", ps.official_description, 5000)}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "hackathon_ideation_assistant",
    contents: prompt,
    schema: ideationSchema,
    preferredTier: "balanced",
  });

  const { data, error } = await supabase
    .from("hackathon_ideas")
    .insert({
      user_id: userId,
      problem_statement_id: ps.id,
      participation_id: params.participationId ?? null,
      title: res.data.title,
      summary: res.data.summary,
      features: res.data.features,
      tech_stack: res.data.techStack,
      gemini_integration_notes: res.data.geminiIntegrationNotes,
      cloud_architecture: res.data.cloudArchitecture,
      mvp_scope: res.data.mvpScope,
      roadmap: res.data.roadmap,
      demo_flow: res.data.demoFlow,
      presentation_outline: res.data.presentationOutline,
      technical_risks: res.data.technicalRisks,
      is_ai_generated: true,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save hackathon idea.");
  }
  return data as HackathonIdeaRecord;
}

export async function generateHackathonPrepPlanWithGemini(
  supabase: SupabaseClient,
  userId: string,
  params: {
    title: string;
    deadlineDate: string | null;
    teamSizeCount: number;
    problemTitle?: string | null;
  }
): Promise<{
  summary: string;
  tasks: Array<{ title: string; stage: string; priority: "critical" | "high" | "medium" | "normal" | "low" }>;
}> {
  const prompt = `Create a realistic, step-by-step hackathon preparation roadmap for review (do not overload).
Competition: ${params.title}
Deadline: ${params.deadlineDate ?? "Not specified"}
Team Members: ${params.teamSizeCount}
Selected Problem: ${params.problemTitle ?? "To be selected"}
Include stages across Problem Understanding, Stack & Architecture, Core MVP Build, Testing/Deploy, and Demo/Submission.`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "hackathon_prep_planner",
    contents: prompt,
    schema: prepPlanSchema,
    preferredTier: "fast",
  });
  return res.data;
}

/**
 * Pure deterministic team skill & role coverage analysis from user-entered team data.
 * Never infers unverified skills.
 */
export function analyzeTeamSkillGap(params: {
  team: HackathonTeamRecord | null;
  members: HackathonTeamMemberRecord[];
  requiredTechnologies: string[];
}): {
  sizeCompliant: boolean;
  sizeNote: string;
  coveredCapabilities: string[];
  missingCapabilities: string[];
  unassignedRoles: string[];
} {
  const count = params.members.length;
  const minSize = params.team?.required_min_size ?? 1;
  const maxSize = params.team?.required_max_size ?? 4;

  const sizeCompliant = count >= minSize && count <= maxSize;
  const sizeNote =
    count < minSize
      ? `Add ${minSize - count} more member(s) to meet minimum team size (${minSize}).`
      : count > maxSize
      ? `Exceeds maximum team size (${maxSize}) by ${count - maxSize}.`
      : `Team size (${count}) meets requirement (${minSize}–${maxSize}).`;

  const allMemberSkills = new Set(
    params.members.flatMap((m) => m.skills.map((s) => s.toLowerCase().trim()))
  );

  const coveredCapabilities: string[] = [];
  const missingCapabilities: string[] = [];

  for (const req of params.requiredTechnologies) {
    const clean = req.trim();
    if (!clean) continue;
    const hit = [...allMemberSkills].some(
      (s) => s.includes(clean.toLowerCase()) || clean.toLowerCase().includes(s)
    );
    if (hit) coveredCapabilities.push(clean);
    else missingCapabilities.push(clean);
  }

  const assignedRoles = new Set(
    params.members.map((m) => m.role_name.toLowerCase())
  );
  const coreRoles = [
    "Frontend Developer",
    "Backend Developer",
    "AI/ML Developer",
    "Presentation Lead",
  ];
  const unassignedRoles = coreRoles.filter(
    (r) => !assignedRoles.has(r.toLowerCase())
  );

  return {
    sizeCompliant,
    sizeNote,
    coveredCapabilities,
    missingCapabilities,
    unassignedRoles,
  };
}

export function assessParticipationFeasibility(params: {
  deadlineDate: string | null;
  participationMode: string;
  teamCount: number;
  requiredMinTeam: number;
  hasScheduleConflict: boolean;
  willingToTravel: boolean;
}): { status: FeasibilityStatus; note: string } {
  if (!params.deadlineDate && params.participationMode === "unknown") {
    return {
      status: "insufficient_info",
      note: "Verify registration deadline and event mode before committing.",
    };
  }
  if (params.hasScheduleConflict) {
    return {
      status: "scheduling_conflict",
      note: "Calendar shows an overlapping event near competition dates.",
    };
  }
  if (params.teamCount < params.requiredMinTeam) {
    return {
      status: "requires_team",
      note: `Requires at least ${params.requiredMinTeam} team member(s); currently ${params.teamCount}.`,
    };
  }
  if (params.participationMode === "offline" && !params.willingToTravel) {
    return {
      status: "travel_required",
      note: "Offline event requires travel arrangements.",
    };
  }
  return {
    status: "feasible",
    note: "Feasible based on known dates, mode, and recorded team size.",
  };
}

export async function generateHackathonDailyReport(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscoveryReportRecord> {
  const [sourcesRes, scansRes, resultsRes, editionsRes, partRes, changesRes] =
    await Promise.all([
      supabase
        .from("discovery_sources")
        .select("id, status")
        .eq("user_id", userId)
        .eq("domain_type", "hackathon"),
      supabase
        .from("source_scan_runs")
        .select("id, status")
        .eq("user_id", userId)
        .eq("domain_type", "hackathon")
        .limit(30),
      supabase
        .from("discovery_results")
        .select("id, publication_gate, eligibility_status, change_classification")
        .eq("user_id", userId)
        .eq("domain_type", "hackathon")
        .eq("is_dismissed", false),
      supabase
        .from("competition_editions")
        .select("id, edition_status")
        .eq("user_id", userId),
      supabase
        .from("hackathon_participations")
        .select("id, participation_status")
        .eq("user_id", userId),
      supabase
        .from("discovery_change_history")
        .select("id, change_type")
        .eq("user_id", userId)
        .limit(40),
    ]);

  const results = resultsRes.data ?? [];
  const scans = scansRes.data ?? [];
  const editions = editionsRes.data ?? [];
  const activeParticipations = (partRes.data ?? []).filter(
    (p) => !["completed", "withdrawn", "archived", "not_selected"].includes(p.participation_status as string)
  ).length;

  const newCount = results.filter(
    (r) =>
      r.change_classification === "newly_discovered" ||
      r.change_classification === "newly_posted"
  ).length;
  const verifiedOpen = results.filter(
    (r) => r.publication_gate === "verified_open"
  ).length;
  const eligibleCount = results.filter(
    (r) => r.eligibility_status === "eligible"
  ).length;
  const deadlineChanges = (changesRes.data ?? []).filter((c) =>
    String(c.change_type).includes("deadline")
  ).length;

  const recommendations: string[] = [];
  if (verifiedOpen > 0) {
    recommendations.push(
      `Review ${verifiedOpen} verified open hackathon(s) prioritized by theme and location fit.`
    );
  }
  if (activeParticipations > 0) {
    recommendations.push(
      `Check preparation checklist and upcoming round deadlines across ${activeParticipations} active hackathon(s).`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Add a hackathon source (Hack2skill, Unstop, Devpost, MLH, IIT portal) or run Discover Hackathons Now."
    );
  }

  const summary =
    results.length === 0
      ? "No new hackathons discovered yet. Run Discover Hackathons Now or test-scan a source."
      : `${verifiedOpen} verified open hackathon(s) tracked (${newCount} new, ${eligibleCount} eligible, ${editions.filter((e) => e.edition_status === "registration_open").length} open flagship editions).`;

  const { data, error } = await supabase
    .from("discovery_reports")
    .insert({
      user_id: userId,
      domain_type: "hackathon",
      sources_scanned: (sourcesRes.data ?? []).length,
      sources_succeeded: scans.filter((s) => s.status === "completed").length,
      sources_failed: scans.filter((s) => s.status === "failed").length,
      new_count: newCount,
      verified_open_count: verifiedOpen,
      eligible_count: eligibleCount,
      deadline_changes_count: deadlineChanges,
      report_payload: { summary, recommendations },
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save Hackathon Daily Report.");
  }
  return data as DiscoveryReportRecord;
}
