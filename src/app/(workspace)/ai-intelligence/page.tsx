import { redirect } from "next/navigation";
import { AIIntelligenceClient } from "@/components/ai/AIIntelligenceClient";
import { getAllConfiguredModelCapabilities } from "@/lib/ai/capabilities";
import { getGeminiRuntimeConfig } from "@/lib/ai/model-config";
import {
  getAiUsageSummary,
  getOrCreateAiUserPreferences,
} from "@/lib/ai/usage-tracker";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listSmartImportJobs } from "@/services/ai/smart-import.service";
import { ensureUserCategories } from "@/services/category-tag.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "AI Intelligence",
};

export default async function AIIntelligencePage() {
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const runtime = getGeminiRuntimeConfig();
  const [jobs, usage, prefs, categories] = await Promise.all([
    listSmartImportJobs(supabase, userId).catch(() => []),
    getAiUsageSummary(supabase, userId).catch(() => ({
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      requestsToday: 0,
      dailyLimit: runtime.dailyRequestLimit,
      totalTokens: 0,
      groundedRequests: 0,
      multimodalRequests: 0,
      byFeature: [],
      byModel: [],
      recentLogs: [],
    })),
    getOrCreateAiUserPreferences(supabase, userId).catch(() => null),
    ensureUserCategories(supabase, userId).catch(() => []),
  ]);

  return (
    <AIIntelligenceClient
      initialJobs={jobs}
      initialUsage={usage}
      configured={runtime.hasApiKey}
      aiEnabled={runtime.enabled && (prefs?.ai_enabled ?? true)}
      models={getAllConfiguredModelCapabilities()}
      categories={categories}
    />
  );
}
