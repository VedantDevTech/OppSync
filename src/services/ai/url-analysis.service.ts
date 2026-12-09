import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/errors";
import { getCapabilitiesForModel } from "@/lib/ai/capabilities";
import { resolveModelForTier } from "@/lib/ai/model-config";
import {
  extractReadableTextFromHtml,
  safeFetchPublicWebPage,
  validatePublicHttpUrlSyntax,
} from "@/lib/security/ssrf";
import type { UrlRetrievalStatus } from "@/types/ai";

export interface UrlAnalysisOutput {
  normalizedUrl: string;
  domain: string;
  retrievalStatus: UrlRetrievalStatus;
  pageTitle: string | null;
  readableText: string;
  candidateLinks: string[];
  warning: string | null;
}

export async function analyzeOpportunityUrlSource(
  _supabase: SupabaseClient,
  rawUrl: string
): Promise<UrlAnalysisOutput> {
  // 1. Validate URL syntax & protocol synchronously (rejects file://, localhost, metadata)
  const parsedUrl = validatePublicHttpUrlSyntax(rawUrl);
  const normalizedUrl = parsedUrl.toString();
  const domain = parsedUrl.hostname.toLowerCase();

  try {
    const fetched = await safeFetchPublicWebPage(normalizedUrl, 10_000);
    if (fetched.statusCode >= 400) {
      const searchModel = resolveModelForTier("search");
      const caps = getCapabilitiesForModel(searchModel, "search");
      return {
        normalizedUrl: fetched.finalUrl,
        domain,
        retrievalStatus: caps.urlContext ? "url_context_only" : "inaccessible",
        pageTitle: null,
        readableText: "",
        candidateLinks: [],
        warning: `Source HTTP status ${fetched.statusCode}. Falling back to public search/metadata or manual paste if needed.`,
      };
    }

    const isHtmlOrText =
      fetched.contentType.includes("html") ||
      fetched.contentType.includes("text") ||
      fetched.contentType.includes("json") ||
      fetched.contentType === "";

    if (!isHtmlOrText) {
      return {
        normalizedUrl: fetched.finalUrl,
        domain,
        retrievalStatus: "url_context_only",
        pageTitle: null,
        readableText: `Linked non-HTML resource (${fetched.contentType}) at ${fetched.finalUrl}`,
        candidateLinks: [],
        warning:
          "The linked URL is not a standard HTML page; consider uploading the PDF or poster directly if extraction is incomplete.",
      };
    }

    const extracted = extractReadableTextFromHtml(fetched.bodyText);
    const hasMeaningfulContent = extracted.text.length >= 80;

    return {
      normalizedUrl: fetched.finalUrl,
      domain: new URL(fetched.finalUrl).hostname.toLowerCase(),
      retrievalStatus: hasMeaningfulContent ? "retrieved" : "url_context_only",
      pageTitle: extracted.title,
      readableText: extracted.text,
      candidateLinks: extracted.candidateLinks,
      warning: hasMeaningfulContent
        ? null
        : "Page returned minimal server-rendered text (likely client-rendered or gated); Gemini URL Context / Search Grounding will supplement where accessible.",
    };
  } catch (err) {
    if (err instanceof AiError && err.code === "SSRF_BLOCKED") {
      throw err;
    }

    return {
      normalizedUrl,
      domain,
      retrievalStatus: "inaccessible",
      pageTitle: null,
      readableText: "",
      candidateLinks: [],
      warning:
        err instanceof Error
          ? err.message
          : "Source could not be fetched directly. You can paste page content or upload a screenshot/PDF.",
    };
  }
}
