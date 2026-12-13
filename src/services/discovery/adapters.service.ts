import { extractReadableTextFromHtml, safeFetchPublicWebPage } from "@/lib/security/ssrf";
import {
  isStrictInternshipTitleOrTag,
  mapPreferencesToCountryCodes,
  matchesLocationPreferences,
  matchesRolePreferences,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
import type { CareerSourceType, SourceRetrievalMethod } from "@/types/internships";

export interface RawDiscoveredListing {
  externalId: string | null;
  title: string;
  companyName: string;
  url: string;
  applicationUrl: string | null;
  locationText: string | null;
  postingDate: string | null;
  deadlineDate: string | null;
  eventStartDate?: string | null;
  eventEndDate?: string | null;
  descriptionSnippet: string | null;
  rawMetadata?: Record<string, unknown>;
}

export interface AdapterProbeResult {
  adapterName: string;
  sourceType: CareerSourceType;
  retrievalMethod: SourceRetrievalMethod;
  accessible: boolean;
  limitationReason: string | null;
  listings: RawDiscoveredListing[];
  pageTextForAi: string;
  diagnostics?: {
    rawRetrievedCount: number;
    acceptedCount: number;
    rejectedCount: number;
    rejectedReasons: string[];
    httpStatus?: number;
  };
}

export function detectPortalAdapter(url: string): {
  adapterName: string;
  sourceType: CareerSourceType;
  preferredMethod: SourceRetrievalMethod;
} {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (host.includes("greenhouse.io")) {
      return {
        adapterName: "greenhouse_public_api",
        sourceType: "ats_board",
        preferredMethod: "public_ats_api",
      };
    }
    if (host.includes("devpost.com")) {
      return {
        adapterName: "devpost_public",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("devfolio.co")) {
      return {
        adapterName: "devfolio_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "google_search",
      };
    }
    if (host.includes("unstop.com")) {
      return {
        adapterName: "unstop_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "google_search",
      };
    }
    if (host.includes("hack2skill.com")) {
      return {
        adapterName: "hack2skill_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("hackerearth.com")) {
      return {
        adapterName: "hackerearth_challenges",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("mlh.io")) {
      return {
        adapterName: "mlh_events_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("hackerrank.com")) {
      return {
        adapterName: "hackerrank_contests",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("hackculture")) {
      return {
        adapterName: "hackculture_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("meetup.com")) {
      return {
        adapterName: "meetup_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "google_search",
      };
    }
    if (host === "lu.ma" || host.endsWith(".lu.ma") || host.includes("luma.com")) {
      return {
        adapterName: "luma_public",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("eventbrite.")) {
      return {
        adapterName: "eventbrite_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("townscript.com")) {
      return {
        adapterName: "townscript_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("gdg.community.dev") || url.includes("developers.google.com/community")) {
      return {
        adapterName: "gdg_community_portal",
        sourceType: "aggregator",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("awsevents.com") || url.includes("aws.amazon.com/events")) {
      return {
        adapterName: "aws_community_events",
        sourceType: "company_careers",
        preferredMethod: "public_html",
      };
    }
    if (
      host.includes("events.microsoft.com") ||
      host.includes("build.microsoft.com") ||
      host.includes("ignite.microsoft.com") ||
      url.includes("developer.microsoft.com/en-us/reactor")
    ) {
      return {
        adapterName: "microsoft_events_portal",
        sourceType: "company_careers",
        preferredMethod: "public_html",
      };
    }
    if (url.toLowerCase().endsWith(".ics")) {
      return {
        adapterName: "ics_calendar_feed",
        sourceType: "rss_feed",
        preferredMethod: "rss_feed",
      };
    }
    if (host.includes("jobs.lever.co")) {
      return {
        adapterName: "lever_public_api",
        sourceType: "ats_board",
        preferredMethod: "public_ats_api",
      };
    }
    if (host.includes("myworkdayjobs.com")) {
      return {
        adapterName: "workday_portal",
        sourceType: "ats_board",
        preferredMethod: "google_search",
      };
    }
    if (host.includes("amazon.jobs") || host.includes("atoz.amazon")) {
      return {
        adapterName: "amazon_jobs_public",
        sourceType: "company_careers",
        preferredMethod: "public_ats_api",
      };
    }
    if (
      host.includes("careers.google.com") ||
      (host.includes("google.com") && parsed.pathname.toLowerCase().includes("/careers"))
    ) {
      return {
        adapterName: "google_careers_public",
        sourceType: "company_careers",
        preferredMethod: "public_html",
      };
    }
    if (host.includes("smartrecruiters.com") || host.includes("ashbyhq.com") || host.includes("icims.com")) {
      return {
        adapterName: "ats_limited_portal",
        sourceType: "ats_board",
        preferredMethod: "public_html",
      };
    }
    if (url.toLowerCase().endsWith(".xml") || url.toLowerCase().includes("/rss") || url.toLowerCase().includes("feed")) {
      return {
        adapterName: "rss_atom_feed",
        sourceType: "rss_feed",
        preferredMethod: "rss_feed",
      };
    }
    if (host.includes("youtube.com") || host === "youtu.be") {
      return {
        adapterName: "youtube_public_feed",
        sourceType: "rss_feed",
        preferredMethod: url.includes("feeds/videos.xml") ? "rss_feed" : "public_html",
      };
    }
    if (host === "t.me" || host.endsWith(".t.me")) {
      return {
        adapterName: "telegram_public_channel",
        sourceType: "aggregator",
        preferredMethod: parsed.pathname.startsWith("/s/")
          ? "public_html"
          : "manual_review",
      };
    }
    if (host.includes("linkedin.com")) {
      return {
        adapterName: "linkedin_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "manual_review",
      };
    }
    if (host.includes("instagram.com")) {
      return {
        adapterName: "instagram_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "manual_review",
      };
    }
    if (host === "x.com" || host.endsWith(".x.com") || host.includes("twitter.com")) {
      return {
        adapterName: "x_limited_portal",
        sourceType: "aggregator",
        preferredMethod: "manual_review",
      };
    }
    if (host.endsWith(".edu") || host.endsWith(".ac.in")) {
      return {
        adapterName: "university_portal",
        sourceType: "university_portal",
        preferredMethod: "public_html",
      };
    }
    return {
      adapterName: "generic_html_jsonld",
      sourceType: "company_careers",
      preferredMethod: "public_html",
    };
  } catch {
    return {
      adapterName: "generic_html_jsonld",
      sourceType: "custom",
      preferredMethod: "manual_review",
    };
  }
}

export function extractJsonLdJobPostings(
  html: string,
  fallbackOrg: string,
  baseUrl: string
): RawDiscoveredListing[] {
  const results: RawDiscoveredListing[] = [];
  const regex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1] ?? "{}");
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        const typeStr = String(node["@type"] ?? "");
        if (!typeStr.includes("JobPosting")) continue;
        const title = String(node.title ?? "").trim();
        if (!title) continue;

        const orgName =
          typeof node.hiringOrganization?.name === "string"
            ? node.hiringOrganization.name
            : fallbackOrg;
        const jobUrl =
          typeof node.url === "string"
            ? new URL(node.url, baseUrl).toString()
            : baseUrl;

        results.push({
          externalId:
            typeof node.identifier?.value === "string"
              ? node.identifier.value
              : null,
          title,
          companyName: orgName,
          url: jobUrl,
          applicationUrl: jobUrl,
          locationText:
            node.jobLocation?.address?.addressLocality ??
            node.jobLocationType ??
            null,
          postingDate:
            typeof node.datePosted === "string"
              ? node.datePosted.slice(0, 10)
              : null,
          deadlineDate:
            typeof node.validThrough === "string"
              ? node.validThrough.slice(0, 10)
              : null,
          descriptionSnippet:
            typeof node.description === "string"
              ? node.description.replace(/<[^>]+>/g, " ").slice(0, 400)
              : null,
        });
      }
    } catch {
      // Ignore malformed JSON-LD blocks gracefully
    }
  }

  return results;
}

export function extractJsonLdEvents(
  html: string,
  fallbackOrg: string,
  baseUrl: string
): RawDiscoveredListing[] {
  const results: RawDiscoveredListing[] = [];
  const regex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1] ?? "{}");
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
        ? parsed["@graph"]
        : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        const typeStr = String(node["@type"] ?? "");
        if (!/Event|Hackathon|Competition/i.test(typeStr)) continue;
        const title = String(node.name ?? node.title ?? "").trim();
        if (!title) continue;

        const orgName =
          typeof node.organizer?.name === "string"
            ? node.organizer.name
            : fallbackOrg;
        const eventUrl =
          typeof node.url === "string"
            ? new URL(node.url, baseUrl).toString()
            : baseUrl;
        const locName =
          typeof node.location?.name === "string"
            ? node.location.name
            : typeof node.location?.address?.addressLocality === "string"
            ? node.location.address.addressLocality
            : null;

        results.push({
          externalId:
            typeof node.identifier === "string" ? node.identifier : null,
          title,
          companyName: orgName,
          url: eventUrl,
          applicationUrl: eventUrl,
          locationText: locName,
          postingDate: null,
          deadlineDate: null,
          eventStartDate:
            typeof node.startDate === "string" ? node.startDate.slice(0, 10) : null,
          eventEndDate:
            typeof node.endDate === "string" ? node.endDate.slice(0, 10) : null,
          descriptionSnippet:
            typeof node.description === "string"
              ? node.description.replace(/<[^>]+>/g, " ").slice(0, 400)
              : null,
        });
      }
    } catch {
      // Ignore malformed JSON-LD blocks gracefully
    }
  }

  return results;
}

export function parseRssFeedListings(
  xml: string,
  fallbackOrg: string
): RawDiscoveredListing[] {
  const listings: RawDiscoveredListing[] = [];
  const itemRegex = /<(?:item|entry)>([\s\S]*?)<\/(?:item|entry)>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && listings.length < 30) {
    const block = match[1] ?? "";
    const title = /<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(
      block
    )?.[1]?.trim();
    const linkHref =
      /<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block)?.[1] ??
      /<link[^>]*>([\s\S]*?)<\/link>/i.exec(block)?.[1]?.trim();
    const pubDate =
      /<(?:pubDate|published|updated)[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated)>/i.exec(
        block
      )?.[1]?.trim();

    if (!title || !linkHref) continue;

    let postingDate: string | null = null;
    if (pubDate) {
      const d = new Date(pubDate);
      if (!Number.isNaN(d.getTime())) postingDate = d.toISOString().slice(0, 10);
    }

    listings.push({
      externalId: null,
      title,
      companyName: fallbackOrg,
      url: linkHref,
      applicationUrl: linkHref,
      locationText: null,
      postingDate,
      deadlineDate: null,
      descriptionSnippet: null,
    });
  }
  return listings;
}

export function parseIcsFeedListings(
  icsText: string,
  fallbackOrg: string,
  baseUrl: string
): RawDiscoveredListing[] {
  const events: RawDiscoveredListing[] = [];
  const blocks = icsText.split(/BEGIN:VEVENT/i).slice(1);
  for (const blk of blocks.slice(0, 35)) {
    const endIdx = blk.search(/END:VEVENT/i);
    const body = endIdx >= 0 ? blk.slice(0, endIdx) : blk;
    const summary = /^SUMMARY(?:;[^:]*)?:(.+)$/im.exec(body)?.[1]?.trim();
    if (!summary) continue;
    const urlMatch = /^URL(?:;[^:]*)?:(.+)$/im.exec(body)?.[1]?.trim();
    const locMatch = /^LOCATION(?:;[^:]*)?:(.+)$/im.exec(body)?.[1]?.trim() ?? null;
    const dtStart = /^DTSTART(?:;[^:]*)?:(\d{4})(\d{2})(\d{2})/im.exec(body);
    const startDate = dtStart ? `${dtStart[1]}-${dtStart[2]}-${dtStart[3]}` : null;
    events.push({
      externalId: null,
      title: summary,
      companyName: fallbackOrg,
      url: urlMatch || baseUrl,
      applicationUrl: urlMatch || baseUrl,
      locationText: locMatch,
      postingDate: null,
      deadlineDate: null,
      eventStartDate: startDate,
      descriptionSnippet: null,
    });
  }
  return events;
}

/**
 * Executes the appropriate permitted adapter for a career URL.
 * Respects platform boundaries; marks JS/auth-gated portals as `limited_access`
 * for Google Search Grounding rather than attempting anti-bot bypasses.
 */
export async function probeCareerSourceWithAdapter(
  url: string,
  organizationName: string,
  searchContext?: SourceSearchContext
): Promise<AdapterProbeResult> {
  const detected = detectPortalAdapter(url);

  // 1. Try official public Greenhouse Boards JSON API when board slug is clear
  if (detected.adapterName === "greenhouse_public_api") {
    try {
      const slug = new URL(url).pathname.split("/").filter(Boolean)[0];
      if (slug) {
        const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`;
        const res = await safeFetchPublicWebPage(apiUrl, 10_000);
        if (res.statusCode === 200) {
          const parsed = JSON.parse(res.bodyText) as {
            jobs?: Array<{
              id: number;
              title: string;
              absolute_url: string;
              location?: { name?: string };
              updated_at?: string;
            }>;
          };
          const listings: RawDiscoveredListing[] = (parsed.jobs ?? [])
            .map((j) => ({
              externalId: String(j.id),
              title: j.title,
              companyName: organizationName || slug,
              url: j.absolute_url,
              applicationUrl: j.absolute_url,
              locationText: j.location?.name ?? null,
              postingDate: j.updated_at ? j.updated_at.slice(0, 10) : null,
              deadlineDate: null,
              descriptionSnippet: null,
            }))
            .filter(
              (l) =>
                matchesLocationPreferences(l.locationText, searchContext) &&
                matchesRolePreferences(l.title, l.descriptionSnippet, searchContext)
            )
            .slice(0, 40);
          return {
            adapterName: detected.adapterName,
            sourceType: "ats_board",
            retrievalMethod: "public_ats_api",
            accessible: true,
            limitationReason: null,
            listings,
            pageTextForAi: listings.map((l) => `${l.title} (${l.locationText ?? ""}) - ${l.url}`).join("\n"),
          };
        }
      }
    } catch {
      // Fall through cleanly to HTML/Search fallback
    }
  }

  // 2. Try public Lever postings JSON endpoint
  if (detected.adapterName === "lever_public_api") {
    try {
      const slug = new URL(url).pathname.split("/").filter(Boolean)[0];
      if (slug) {
        const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
        const res = await safeFetchPublicWebPage(apiUrl, 10_000);
        if (res.statusCode === 200) {
          const jobs = JSON.parse(res.bodyText) as Array<{
            id: string;
            text: string;
            hostedUrl: string;
            applyUrl?: string;
            categories?: { location?: string; commitment?: string };
            createdAt?: number;
          }>;
          const listings: RawDiscoveredListing[] = jobs
            .map((j) => ({
              externalId: j.id,
              title: j.text,
              companyName: organizationName || slug,
              url: j.hostedUrl,
              applicationUrl: j.applyUrl ?? j.hostedUrl,
              locationText: j.categories?.location ?? null,
              postingDate: j.createdAt
                ? new Date(j.createdAt).toISOString().slice(0, 10)
                : null,
              deadlineDate: null,
              descriptionSnippet: j.categories?.commitment ?? null,
            }))
            .filter(
              (l) =>
                matchesLocationPreferences(l.locationText, searchContext) &&
                matchesRolePreferences(l.title, l.descriptionSnippet, searchContext)
            )
            .slice(0, 40);
          return {
            adapterName: detected.adapterName,
            sourceType: "ats_board",
            retrievalMethod: "public_ats_api",
            accessible: true,
            limitationReason: null,
            listings,
            pageTextForAi: listings.map((l) => `${l.title} (${l.locationText ?? ""}) - ${l.url}`).join("\n"),
          };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 2b. Try official public Amazon Jobs search JSON endpoint with user-preference filtering & bounded pagination
  if (detected.adapterName === "amazon_jobs_public") {
    let lastHttpStatus: number | undefined;
    let hadRequestFailure = false;
    let rawRetrievedCount = 0;
    let rejectedCount = 0;
    const rejectedReasons: string[] = [];

    try {
      const countryCodes = mapPreferencesToCountryCodes(searchContext);
      const countryQuery = countryCodes
        .map((c) => `normalized_country_code[]=${encodeURIComponent(c)}`)
        .join("&");

      const seenJobs = new Map<string, RawDiscoveredListing>();
      const queryTerms = ["intern", "internship"];

      for (const baseQuery of queryTerms) {
        const pageLimit = baseQuery === "intern" ? 2 : 1;
        for (let page = 0; page < pageLimit; page += 1) {
          const offset = page * 50;
          const paramsParts = [
            `base_query=${encodeURIComponent(baseQuery)}`,
            `result_limit=50`,
            `offset=${offset}`,
          ];
          if (countryQuery) paramsParts.push(countryQuery);
          const apiUrl = `https://www.amazon.jobs/en/search.json?${paramsParts.join("&")}`;
          const res = await safeFetchPublicWebPage(apiUrl, 10_000);
          lastHttpStatus = res.statusCode;
          if (res.statusCode !== 200) {
            hadRequestFailure = true;
            break;
          }

          const parsed = JSON.parse(res.bodyText) as {
            hits?: number;
            jobs?: Array<{
              id?: string | number;
              id_icims?: string | number;
              title?: string;
              company_name?: string;
              normalized_location?: string;
              location?: string;
              job_category?: string;
              job_schedule_type?: string;
              job_path?: string;
              url_next_step?: string;
              posted_date?: string;
              description_short?: string;
              basic_qualifications?: string;
              preferred_qualifications?: string;
            }>;
          };

          const rawJobs = parsed.jobs ?? [];
          rawRetrievedCount += rawJobs.length;

          for (const j of rawJobs) {
            if (!j.title || !j.job_path) continue;
            const title = j.title.trim();
            const isInternOrUni =
              isStrictInternshipTitleOrTag(title) ||
              (j.job_schedule_type ?? "").toLowerCase().includes("intern");

            if (!isInternOrUni) {
              rejectedCount += 1;
              if (rejectedReasons.length < 8) rejectedReasons.push(`${title}: non-internship role`);
              continue;
            }

            const locText = j.normalized_location ?? j.location ?? null;
            if (!matchesLocationPreferences(locText, searchContext)) {
              rejectedCount += 1;
              if (rejectedReasons.length < 8) rejectedReasons.push(`${title}: location mismatch (${locText ?? "unknown"})`);
              continue;
            }
            if (
              !matchesRolePreferences(
                title,
                `${j.job_category ?? ""} ${j.description_short ?? ""}`,
                searchContext
              )
            ) {
              rejectedCount += 1;
              if (rejectedReasons.length < 8) rejectedReasons.push(`${title}: role mismatch (${j.job_category ?? "n/a"})`);
              continue;
            }

            const jobUrl = j.job_path.startsWith("http")
              ? j.job_path
              : `https://www.amazon.jobs${j.job_path.startsWith("/") ? "" : "/"}${j.job_path}`;
            const reqId = String(j.id_icims ?? j.id ?? j.job_path);
            if (seenJobs.has(reqId)) continue;

            const rawPosted = j.posted_date ? Date.parse(j.posted_date) : NaN;
            const postingDate = Number.isFinite(rawPosted)
              ? new Date(rawPosted).toISOString().slice(0, 10)
              : null;
            const snippetRaw = j.description_short || j.basic_qualifications || "";

            seenJobs.set(reqId, {
              externalId: reqId,
              title,
              companyName: j.company_name?.trim() || organizationName || "Amazon",
              url: jobUrl,
              applicationUrl: j.url_next_step || jobUrl,
              locationText: locText,
              postingDate,
              deadlineDate: null,
              descriptionSnippet: snippetRaw
                ? snippetRaw.replace(/\s+/g, " ").trim().slice(0, 500)
                : null,
              rawMetadata: {
                requisitionId: reqId,
                jobCategory: j.job_category ?? null,
                basicQualifications: j.basic_qualifications ?? null,
                preferredQualifications: j.preferred_qualifications ?? null,
                officialSourceApi: "amazon_jobs_public",
              },
            });
          }

          if (rawJobs.length < 50 || (parsed.hits ?? 0) <= offset + rawJobs.length) {
            break;
          }
        }
      }

      if (hadRequestFailure && seenJobs.size === 0) {
        return {
          adapterName: detected.adapterName,
          sourceType: "company_careers",
          retrievalMethod: "public_ats_api",
          accessible: false,
          limitationReason: `Amazon Jobs public API failed (HTTP ${lastHttpStatus ?? "error"}).`,
          listings: [],
          pageTextForAi: "",
          diagnostics: {
            rawRetrievedCount,
            acceptedCount: 0,
            rejectedCount,
            rejectedReasons,
            httpStatus: lastHttpStatus,
          },
        };
      }

      const listings = [...seenJobs.values()].slice(0, 25);
      return {
        adapterName: detected.adapterName,
        sourceType: "company_careers",
        retrievalMethod: "public_ats_api",
        accessible: true,
        limitationReason: null,
        listings,
        pageTextForAi: listings
          .map((l) => `${l.title} (${l.locationText ?? ""}) - ${l.url}`)
          .join("\n"),
        diagnostics: {
          rawRetrievedCount,
          acceptedCount: listings.length,
          rejectedCount,
          rejectedReasons,
          httpStatus: lastHttpStatus,
        },
      };
    } catch {
      return {
        adapterName: detected.adapterName,
        sourceType: "company_careers",
        retrievalMethod: "public_ats_api",
        accessible: false,
        limitationReason: "Amazon Jobs public API request or JSON parsing failed.",
        listings: [],
        pageTextForAi: "",
        diagnostics: {
          rawRetrievedCount,
          acceptedCount: 0,
          rejectedCount,
          rejectedReasons,
          httpStatus: lastHttpStatus,
        },
      };
    }
  }

  // 2c. Try official Google Careers HTML embedded ds:1 structured JSON
  if (detected.adapterName === "google_careers_public") {
    try {
      const countryCodes = mapPreferencesToCountryCodes(searchContext);
      const codeToGoogleLoc: Record<string, string> = {
        IND: "India",
        USA: "United States",
        GBR: "United Kingdom",
        DEU: "Germany",
        CAN: "Canada",
        SGP: "Singapore",
      };
      const locParam = countryCodes[0] ? codeToGoogleLoc[countryCodes[0]] : undefined;
      const gUrl = new URL("https://www.google.com/about/careers/applications/jobs/results/");
      gUrl.searchParams.set("q", "intern");
      if (locParam) gUrl.searchParams.set("location", locParam);

      const res = await safeFetchPublicWebPage(gUrl.toString(), 12_000);
      if (res.statusCode === 200) {
        const m = res.bodyText.match(
          /AF_initDataCallback\(\{key:\s*'ds:1'[^}]*data:([\s\S]*?),\s*sideChannel:/
        );
        if (m?.[1]) {
          const parsed = JSON.parse(m[1]) as [unknown[]?];
          const rows = Array.isArray(parsed?.[0]) ? (parsed[0] as unknown[][]) : [];
          const listings: RawDiscoveredListing[] = [];

          for (const j of rows) {
            const jobId = typeof j[0] === "string" ? j[0] : String(j[0] ?? "");
            const title = typeof j[1] === "string" ? j[1].trim() : "";
            const applyUrl = typeof j[2] === "string" ? j[2] : null;
            if (!jobId || !title || !isStrictInternshipTitleOrTag(title)) continue;

            const locsArr = Array.isArray(j[9]) ? (j[9] as unknown[][]) : [];
            const locText =
              locsArr
                .map((l) => (typeof l[0] === "string" ? l[0] : ""))
                .filter(Boolean)
                .join(" | ") || null;

            if (!matchesLocationPreferences(locText, searchContext, title)) continue;
            if (!matchesRolePreferences(title, null, searchContext)) continue;

            const slug = title
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "")
              .slice(0, 70);
            const detailUrl = `https://www.google.com/about/careers/applications/jobs/results/${jobId}-${slug}`;

            const qualHtml =
              Array.isArray(j[4]) && typeof j[4][1] === "string" ? j[4][1] : "";
            const descHtml =
              Array.isArray(j[3]) && typeof j[3][1] === "string" ? j[3][1] : "";
            const stripTags = (s: string) =>
              s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
            const qualText = stripTags(qualHtml);
            const descText = stripTags(descHtml);

            const epochSec =
              Array.isArray(j[12]) && typeof j[12][0] === "number" ? j[12][0] : null;
            const postingDate = epochSec
              ? new Date(epochSec * 1000).toISOString().slice(0, 10)
              : null;

            listings.push({
              externalId: jobId,
              title,
              companyName: typeof j[7] === "string" ? j[7] : organizationName || "Google",
              url: detailUrl,
              applicationUrl: applyUrl ?? detailUrl,
              locationText: locText,
              postingDate,
              deadlineDate: null,
              descriptionSnippet: (descText || qualText).slice(0, 500) || null,
              rawMetadata: {
                requisitionId: jobId,
                basicQualifications: qualText.slice(0, 800) || null,
                officialSourceApi: "google_careers_public",
              },
            });
          }

          return {
            adapterName: detected.adapterName,
            sourceType: "company_careers",
            retrievalMethod: "public_html",
            accessible: true,
            limitationReason: null,
            listings: listings.slice(0, 25),
            pageTextForAi: listings
              .map((l) => `${l.title} (${l.locationText ?? ""}) - ${l.url}`)
              .join("\n"),
          };
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Ethical social boundary check: never bypass LinkedIn/Instagram/X authentication walls
  if (
    detected.adapterName === "linkedin_limited_portal" ||
    detected.adapterName === "instagram_limited_portal" ||
    detected.adapterName === "x_limited_portal"
  ) {
    return {
      adapterName: detected.adapterName,
      sourceType: "aggregator",
      retrievalMethod: "manual_review",
      accessible: false,
      limitationReason:
        "Social platform restricts unauthenticated automated scraping. OppSync does not bypass login walls; use Social Media Import to paste public announcement text or upload a poster/screenshot for official cross-verification.",
      listings: [],
      pageTextForAi: "",
    };
  }

  // 3. Public HTML / RSS / JSON-LD check
  try {
    const res = await safeFetchPublicWebPage(url, 10_000);
    if (res.statusCode >= 400) {
      return {
        adapterName: detected.adapterName,
        sourceType: detected.sourceType,
        retrievalMethod: "google_search",
        accessible: false,
        limitationReason: `HTTP ${res.statusCode} returned by portal. Using Google Search Grounding for official listings where accessible.`,
        listings: [],
        pageTextForAi: "",
      };
    }

    if (
      res.contentType.includes("text/calendar") ||
      res.bodyText.includes("BEGIN:VCALENDAR")
    ) {
      const icsListings = parseIcsFeedListings(
        res.bodyText,
        organizationName,
        res.finalUrl
      );
      if (icsListings.length > 0) {
        return {
          adapterName: "ics_calendar_feed",
          sourceType: "rss_feed",
          retrievalMethod: "rss_feed",
          accessible: true,
          limitationReason: null,
          listings: icsListings,
          pageTextForAi: icsListings.map((l) => `${l.title} (${l.deadlineDate ?? ""})`).join("\n"),
        };
      }
    }

    if (
      res.contentType.includes("xml") ||
      res.contentType.includes("rss") ||
      res.contentType.includes("atom") ||
      res.bodyText.trimStart().startsWith("<rss") ||
      res.bodyText.trimStart().startsWith("<feed") ||
      res.bodyText.trimStart().startsWith("<?xml")
    ) {
      const feedListings = parseRssFeedListings(res.bodyText, organizationName);
      if (feedListings.length > 0) {
        return {
          adapterName: "rss_atom_feed",
          sourceType: "rss_feed",
          retrievalMethod: "rss_feed",
          accessible: true,
          limitationReason: null,
          listings: feedListings,
          pageTextForAi: feedListings.map((l) => `${l.title} - ${l.url}`).join("\n"),
        };
      }
    }

    const jsonLdListings = extractJsonLdJobPostings(
      res.bodyText,
      organizationName,
      res.finalUrl
    );
    const eventJsonLdListings =
      jsonLdListings.length > 0
        ? []
        : extractJsonLdEvents(res.bodyText, organizationName, res.finalUrl);
    const structuredListings =
      jsonLdListings.length > 0 ? jsonLdListings : eventJsonLdListings;
    const readable = extractReadableTextFromHtml(res.bodyText, 16_000);

    if (structuredListings.length > 0) {
      return {
        adapterName: detected.adapterName,
        sourceType: detected.sourceType,
        retrievalMethod: "jobposting_jsonld",
        accessible: true,
        limitationReason: null,
        listings: structuredListings,
        pageTextForAi: readable.text,
      };
    }

    if (readable.text.length < 100) {
      return {
        adapterName: detected.adapterName,
        sourceType: detected.sourceType,
        retrievalMethod: "google_search",
        accessible: false,
        limitationReason:
          "Career portal relies on client-side SPA rendering or anti-bot protections; OppSync will use official Google Search Grounding and URL Context instead of bypassing controls.",
        listings: [],
        pageTextForAi: readable.text,
      };
    }

    return {
      adapterName: detected.adapterName,
      sourceType: detected.sourceType,
      retrievalMethod: "public_html",
      accessible: true,
      limitationReason: null,
      listings: [],
      pageTextForAi: `${readable.title ?? ""}\n${readable.text}\nLinks:\n${readable.candidateLinks.join("\n")}`,
    };
  } catch (err) {
    return {
      adapterName: detected.adapterName,
      sourceType: detected.sourceType,
      retrievalMethod: "google_search",
      accessible: false,
      limitationReason:
        err instanceof Error
          ? err.message
          : "Source unreachable via direct fetch; manual import or Search Grounding fallback available.",
      listings: [],
      pageTextForAi: "",
    };
  }
}

export function isInternshipCandidateTitle(
  title: string,
  keywords: string[] = [],
  excluded: string[] = []
): boolean {
  const lower = title.toLowerCase();
  for (const ex of excluded) {
    if (ex && lower.includes(ex.toLowerCase())) return false;
  }
  const hasInternWord =
    /\b(intern|internship|student researcher|co-op|summer analyst|early career|apprentice|apprenticeship)\b/i.test(
      lower
    );
  if (!hasInternWord) return false;
  if (keywords.length > 0) {
    return (
      keywords.some((k) => lower.includes(k.toLowerCase())) || hasInternWord
    );
  }
  return true;
}

export function isHackathonCandidateTitle(
  title: string,
  keywords: string[] = [],
  excluded: string[] = []
): boolean {
  const lower = title.toLowerCase();
  for (const ex of excluded) {
    if (ex && lower.includes(ex.toLowerCase())) return false;
  }
  const hasHackWord =
    /\b(hackathon|hack|techfest|datathon|ideathon|codethon|buildathon|challenge|innovation|competition|contest|imagine cup|sparkle|techathon|shaastra|sih)\b/i.test(
      lower
    );
  if (hasHackWord) return true;
  if (keywords.length > 0) {
    return keywords.some((k) => k && lower.includes(k.toLowerCase()));
  }
  return false;
}

export function isEventCandidateTitle(
  title: string,
  keywords: string[] = [],
  excluded: string[] = []
): boolean {
  const lower = title.toLowerCase();
  for (const ex of excluded) {
    if (ex && lower.includes(ex.toLowerCase())) return false;
  }
  const hasEventWord =
    /\b(conference|summit|meetup|workshop|seminar|webinar|bootcamp|devfest|community day|symposium|expo|career fair|tech talk|study jam|hands-on|lab|keynote|reactor|re:invent|ignite|build|gtc|i\/o|cloud next|session|forum)\b/i.test(
      lower
    );
  if (hasEventWord) return true;
  if (keywords.length > 0) {
    return keywords.some((k) => k && lower.includes(k.toLowerCase()));
  }
  return false;
}

export function isSocialOpportunityCandidateTitle(
  title: string,
  keywords: string[] = [],
  excluded: string[] = []
): boolean {
  const lower = title.toLowerCase();
  for (const ex of excluded) {
    if (ex && lower.includes(ex.toLowerCase())) return false;
  }
  if (
    isInternshipCandidateTitle(title, keywords, excluded) ||
    isHackathonCandidateTitle(title, keywords, excluded) ||
    isEventCandidateTitle(title, keywords, excluded)
  ) {
    return true;
  }
  return /\b(scholarship|fellowship|grant|program|bootcamp|cohort|hiring|off[\s-]?campus|apply|registration|deadline|voucher|certification|open[\s-]?source|gsoc|lfx)\b/i.test(
    lower
  );
}
