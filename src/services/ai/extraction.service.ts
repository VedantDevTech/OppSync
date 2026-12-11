import type { SupabaseClient } from "@supabase/supabase-js";
import { getCapabilitiesForModel } from "@/lib/ai/capabilities";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { resolveModelForTier } from "@/lib/ai/model-config";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import { executeRoutedStructuredAi } from "@/lib/intelligence/routing/router.service";
import { buildOpportunityExtractionPrompt } from "@/prompts/opportunity-prompts";
import type { ExtractedOpportunityCandidate } from "@/types/ai";

export async function extractOpportunitiesFromTextOrUrl(params: {
  supabase: SupabaseClient;
  userId: string;
  sourceLabel: string;
  content: string;
  sourceUrl?: string | null;
  availableCategories: string[];
  allowUrlContextTool?: boolean;
}): Promise<{
  opportunities: ExtractedOpportunityCandidate[];
  modelId: string;
  groundingUrls: string[];
}> {
  const prompt = buildOpportunityExtractionPrompt({
    sourceLabel: params.sourceLabel,
    content: params.content,
    sourceUrl: params.sourceUrl,
    availableCategories: params.availableCategories,
  });

  const balancedCaps = getCapabilitiesForModel(
    resolveModelForTier("balanced"),
    "balanced"
  );
  const useUrlContext = Boolean(
    params.allowUrlContextTool && params.sourceUrl && balancedCaps.urlContext
  );

  try {
    const response = await generateStructuredWithGemini({
      supabase: params.supabase,
      userId: params.userId,
      feature: useUrlContext ? "url_extraction" : "text_extraction",
      contents: prompt,
      schema: multiOpportunityExtractionSchema,
      preferredTier: "balanced",
      requiredCapabilities: useUrlContext
        ? ["textInput", "structuredOutput", "urlContext"]
        : ["textInput", "structuredOutput"],
      useUrlContext,
    });

    return {
      opportunities: response.data.opportunities,
      modelId: response.modelId,
      groundingUrls: response.groundingUrls,
    };
  } catch (err) {
    if (useUrlContext) {
      try {
        const response = await generateStructuredWithGemini({
          supabase: params.supabase,
          userId: params.userId,
          feature: "text_extraction_fallback",
          contents: prompt,
          schema: multiOpportunityExtractionSchema,
          preferredTier: "balanced",
          requiredCapabilities: ["textInput", "structuredOutput"],
          useUrlContext: false,
        });
        return {
          opportunities: response.data.opportunities,
          modelId: response.modelId,
          groundingUrls: response.groundingUrls,
        };
      } catch {
        // Fall through to multi-provider routed fallback (Groq -> Gemini)
      }
    }

    const routed = await executeRoutedStructuredAi({
      supabase: params.supabase,
      userId: params.userId,
      feature: "text_extraction_routed_fallback",
      operation: "structured_ai",
      moduleName: "smart_import",
      prompt,
      schema: multiOpportunityExtractionSchema,
      complexity: "routine",
    });
    if (routed.status === "success" && routed.data) {
      return {
        opportunities: routed.data.opportunities,
        modelId: `${routed.provider}:${routed.modelId ?? "default"}`,
        groundingUrls: [],
      };
    }
    throw err;
  }
}

export function mapExtractedCategoryToSlug(rawCategory: string | null): string {
  const text = (rawCategory ?? "").toLowerCase();
  if (text.includes("intern")) return "internships";
  if (text.includes("hackathon")) return "hackathons";
  if (text.includes("voucher")) return "certification-vouchers";
  if (text.includes("certif")) return "certifications";
  if (text.includes("competit")) return "competitions";
  if (text.includes("scholar")) return "scholarships";
  if (text.includes("fellow")) return "fellowships";
  if (text.includes("research")) return "research-opportunities";
  if (text.includes("ambassador")) return "campus-ambassador";
  if (text.includes("leadership")) return "student-leadership";
  if (text.includes("workshop")) return "workshops";
  if (text.includes("webinar")) return "webinars";
  if (text.includes("assessment")) return "online-assessments";
  if (text.includes("interview")) return "interviews";
  if (text.includes("course")) return "courses";
  if (text.includes("event") || text.includes("conf")) return "events";
  if (text.includes("job")) return "jobs";
  return "other-opportunities";
}
