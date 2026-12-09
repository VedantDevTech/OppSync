import type { SupabaseClient } from "@supabase/supabase-js";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { assistantAnswerSchema } from "@/lib/ai/validation";
import { buildOpportunityAssistantPrompt } from "@/prompts/opportunity-prompts";
import { getOpportunityDetailBundle } from "@/services/opportunity.service";
import type { z } from "zod";

export async function askOpportunityAssistant(params: {
  supabase: SupabaseClient;
  userId: string;
  opportunityId: string;
  question: string;
}): Promise<z.infer<typeof assistantAnswerSchema> & { modelId: string }> {
  const [detail, profileRes, careerRes, evidenceRes] = await Promise.all([
    getOpportunityDetailBundle(params.supabase, params.userId, params.opportunityId),
    params.supabase
      .from("user_profiles")
      .select("full_name, city, country")
      .eq("id", params.userId)
      .maybeSingle(),
    params.supabase
      .from("career_profiles")
      .select("education_level, degree, institution, academic_year, graduation_year, professional_status, existing_skills, career_interests")
      .eq("user_id", params.userId)
      .maybeSingle(),
    params.supabase
      .from("ai_verification_evidence")
      .select("field_name, field_value, source_url, verification_status, evidence_excerpt")
      .eq("opportunity_id", params.opportunityId)
      .eq("user_id", params.userId)
      .limit(12),
  ]);

  if (!detail) {
    throw new Error("Opportunity not found.");
  }

  const profileSummary = JSON.stringify({
    location: [profileRes.data?.city, profileRes.data?.country]
      .filter(Boolean)
      .join(", "),
    career: careerRes.data ?? {},
  });

  const evidenceSummary = JSON.stringify(evidenceRes.data ?? []);

  const prompt = buildOpportunityAssistantPrompt({
    question: params.question,
    opportunity: detail.opportunity,
    profileSummary,
    evidenceSummary,
  });

  const res = await generateStructuredWithGemini({
    supabase: params.supabase,
    userId: params.userId,
    feature: "opportunity_assistant_qa",
    contents: prompt,
    schema: assistantAnswerSchema,
    preferredTier: "balanced",
    requiredCapabilities: ["textInput", "structuredOutput"],
  });

  return {
    ...res.data,
    modelId: res.modelId,
  };
}
