export type ProviderName =
  | "gemini"
  | "groq"
  | "tavily"
  | "exa"
  | "serper"
  | "firecrawl"
  | "scrapy_cloud"
  | "youtube";

export type OperationType =
  | "web_search"
  | "semantic_search"
  | "targeted_search"
  | "content_extraction"
  | "structured_ai"
  | "summarization"
  | "advanced_reasoning"
  | "multimodal"
  | "website_crawl"
  | "health_check";

export type ProviderCapability =
  | "web_search"
  | "semantic_search"
  | "targeted_search"
  | "structured_ai"
  | "summarization"
  | "advanced_reasoning"
  | "multimodal"
  | "page_extraction"
  | "website_crawl";

export type NormalizedErrorCode =
  | "API_KEY_MISSING"
  | "API_KEY_INVALID"
  | "PROVIDER_DISABLED"
  | "PROVIDER_UNAVAILABLE"
  | "MODEL_UNAVAILABLE"
  | "CAPABILITY_UNSUPPORTED"
  | "RATE_LIMIT_EXCEEDED"
  | "DAILY_QUOTA_EXHAUSTED"
  | "MONTHLY_QUOTA_EXHAUSTED"
  | "INTRODUCTORY_CREDITS_EXHAUSTED"
  | "BILLING_REQUIRED"
  | "INVALID_RESPONSE"
  | "INVALID_STRUCTURED_OUTPUT"
  | "SOURCE_UNAVAILABLE"
  | "SOURCE_ACCESS_RESTRICTED"
  | "REQUEST_TIMEOUT"
  | "CRAWL_FAILED"
  | "VERIFICATION_FAILED";

export interface NormalizedSearchResultItem {
  title: string;
  url: string;
  snippet: string;
  publishedDate: string | null;
  score: number | null;
  provider: ProviderName;
  sourceDomain: string | null;
}

export interface NormalizedExtractionData {
  url: string;
  finalUrl: string;
  title: string | null;
  contentText: string;
  markdown: string | null;
  jsonLdCount: number;
  method: string;
}

export interface ProviderUsageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  creditsUsed: number;
  estimatedCostUsd: number;
  isEstimated: boolean;
}

export interface NormalizedProviderResponse<TData = unknown> {
  provider: ProviderName;
  modelId: string | null;
  operation: OperationType;
  queryOrSource: string;
  status: "success" | "cached" | "error";
  data: TData | null;
  sourceUrls: string[];
  evidence: Array<{
    url: string;
    excerpt: string;
    retrievedAt: string;
  }>;
  retrievedAt: string;
  durationMs: number;
  usage: ProviderUsageMetrics;
  errorCode: NormalizedErrorCode | null;
  errorMessage: string | null;
  httpStatus: number | null;
  retryable: boolean;
  retryAfterSeconds: number | null;
  cacheStatus: "hit" | "miss" | "bypassed";
  verificationStatus: "unverified_signal" | "official_source" | "not_applicable";
}

export interface ProviderStatusSummary {
  provider: ProviderName;
  displayName: string;
  configured: boolean;
  enabled: boolean;
  keyRotationRequired: boolean;
  connectionStatus:
    | "connected"
    | "degraded"
    | "unconfigured"
    | "key_rotation_required"
    | "quota_exhausted"
    | "error"
    | "deferred";
  capabilities: ProviderCapability[];
  billingModel: string;
  planningAllowanceLabel: string;
  localUsageToday: number;
  localUsageMonthOrLifetime: number;
  remainingLabel: string;
  isUsageEstimated: boolean;
  lastSuccessAt: string | null;
  lastLatencyMs: number | null;
  lastError: string | null;
  cooldownUntil: string | null;
  primaryResponsibilities: string[];
  supportedModels: string[];
}

export interface MultiApiAnalyticsBundle {
  providers: ProviderStatusSummary[];
  externalSearchBudget: {
    dailyTotalLimit: number;
    usedToday: number;
    modules: {
      internship: { limit: number; used: number };
      hackathon: { limit: number; used: number };
      event: { limit: number; used: number };
      social?: { limit: number; used: number };
      manual: { limit: number; used: number };
    };
  };
  totals: {
    totalRequests30d: number;
    cacheHits30d: number;
    cacheHitRatePct: number;
    fallbackCount30d: number;
    totalCreditsUsed30d: number;
    estimatedCostUsd: number;
    avgLatencyMs: number | null;
    verifiedResultsCount: number;
  };
  requestsByProvider: Array<{
    provider: ProviderName;
    requests: number;
    failures: number;
    cacheHits: number;
    credits: number;
    tokens: number;
    avgLatencyMs: number | null;
  }>;
  recentRoutingLogs: Array<{
    id: string;
    operation_type: string;
    module_name: string;
    selected_provider: string;
    fallback_providers: string[];
    ai_necessary: boolean;
    cache_hit: boolean;
    decision_reason: string;
    created_at: string;
  }>;
  recentErrors: Array<{
    id: string;
    provider_name: string;
    operation_type: string;
    error_code: string;
    safe_message: string;
    created_at: string;
  }>;
  recentBenchmarks: Array<{
    id: string;
    benchmark_category: string;
    query_text: string;
    winner_provider: string | null;
    provider_results: unknown;
    created_at: string;
  }>;
  billingMode: "free" | "paid_allowed";
  dopplerEnabled: boolean;
  scrapyCloudDeferred?: boolean;
  scrapyProjectId: string;
}
