import * as cheerio from "cheerio";
import type { NormalizedExtractionData } from "@/lib/intelligence/types";
import { safeFetchPublicWebPage, validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";

/**
 * Deterministic HTTP + Cheerio HTML/JSON-LD/OpenGraph extractor.
 * Executed prior to Firecrawl or Gemini so simple permitted pages incur zero AI/credit cost.
 */
export function extractWithCheerio(
  html: string,
  url: string,
  finalUrl: string
): NormalizedExtractionData {
  const $ = cheerio.load(html);

  const jsonLdScripts = $('script[type="application/ld+json"]').length;
  $("script, style, noscript, svg").remove();

  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").text().trim() ||
    null;

  const metaDescription =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    "";

  const mainText = ($("main").text() || $("article").text() || $("body").text() || "")
    .replace(/\s+/g, " ")
    .trim();

  const combinedText = [metaDescription, mainText]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 16_000);

  return {
    url,
    finalUrl,
    title,
    contentText: combinedText,
    markdown: null,
    jsonLdCount: jsonLdScripts,
    method: "http_cheerio",
  };
}

export async function fetchAndExtractWithCheerio(url: string): Promise<{
  ok: boolean;
  statusCode: number | null;
  data: NormalizedExtractionData | null;
  needsAdvancedExtraction: boolean;
  errorMessage?: string;
}> {
  try {
    validatePublicHttpUrlSyntax(url);
    const res = await safeFetchPublicWebPage(url, 10_000);
    if (res.statusCode >= 400 || !res.bodyText) {
      return {
        ok: false,
        statusCode: res.statusCode,
        data: null,
        needsAdvancedExtraction: res.statusCode < 500 && res.statusCode !== 401 && res.statusCode !== 403,
        errorMessage: `HTTP ${res.statusCode} returned by server.`,
      };
    }

    const parsed = extractWithCheerio(res.bodyText, url, res.finalUrl);
    const sparseJsShell = parsed.contentText.length < 120 && parsed.jsonLdCount === 0;

    return {
      ok: true,
      statusCode: res.statusCode,
      data: parsed,
      needsAdvancedExtraction: sparseJsShell,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      data: null,
      needsAdvancedExtraction: false,
      errorMessage: err instanceof Error ? err.message : "Failed HTTP retrieval.",
    };
  }
}
