import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateSearchGroundedTextWithGemini,
  generateStructuredWithGemini,
} from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { geminiVerificationOutputSchema } from "@/lib/ai/validation";
import { buildOfficialVerificationPrompt } from "@/prompts/opportunity-prompts";
import type { z } from "zod";

export type GroundedVerificationRaw = z.infer<typeof geminiVerificationOutputSchema>;

/**
 * Runs two-step Search Grounded official verification:
 *   Step 1: Plain-text Google Search Grounding (separated from responseJsonSchema)
 *   Step 2: Structured classification on Primary (`gemini-3.5-flash-lite`)
 * Falls back cleanly when Search Grounding is unavailable on the active tier.
 */
export async function runGoogleSearchGroundingCheck(params: {
  supabase: SupabaseClient;
  userId: string;
  title: string;
  organization: string | null;
  submittedUrl: string | null;
  extractedAppUrl: string | null;
  extractedDeadline: string | null;
}): Promise<{
  result: GroundedVerificationRaw;
  modelId: string;
  groundingQueries: string[];
  groundingUrls: string[];
}> {
  const queryPrompt = `Verify the official source, registration status, and application deadline for:
- Title: ${params.title}
- Organization: ${params.organization ?? "Unknown"}
- Submitted URL: ${params.submittedUrl ?? "None"}
- Application URL: ${params.extractedAppUrl ?? "None"}
- Deadline: ${params.extractedDeadline ?? "Unknown"}

Return only factual findings with exact official domain URLs.`;

  const groundedText = await generateSearchGroundedTextWithGemini({
    supabase: params.supabase,
    userId: params.userId,
    feature: "google_search_grounding_verification",
    prompt: queryPrompt,
    searchModule: "manual",
  });

  const verificationPrompt = `${buildOfficialVerificationPrompt({
    title: params.title,
    organization: params.organization,
    submittedUrl: params.submittedUrl,
    extractedAppUrl: params.extractedAppUrl,
    extractedDeadline: params.extractedDeadline,
  })}

Search Grounding Findings:
${wrapUntrustedSource("grounding_summary", groundedText.text, 6000)}
Citations: ${groundedText.groundingUrls.join(", ") || "None"}`;

  const response = await generateStructuredWithGemini({
    supabase: params.supabase,
    userId: params.userId,
    feature: "verification_classification",
    contents: verificationPrompt,
    schema: geminiVerificationOutputSchema,
    preferredTier: "balanced",
    requiredCapabilities: ["textInput", "structuredOutput"],
    useGoogleSearch: false,
    useUrlContext: false,
  });

  return {
    result: response.data,
    modelId: groundedText.modelId,
    groundingQueries: groundedText.groundingQueries,
    groundingUrls: groundedText.groundingUrls,
  };
}
