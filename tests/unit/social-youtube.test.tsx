import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  detectPortalAdapter,
  isSocialOpportunityCandidateTitle,
} from "@/services/discovery/adapters.service";
import {
  buildTimestampedYouTubeUrl,
  extractUrlsFromText,
  extractYouTubeVideoId,
  filterOfficialCandidateUrls,
  normalizeYouTubeVideoUrl,
  parseIso8601DurationSeconds,
  parseYouTubeAtomFeed,
  scoreYouTubeMetadataRelevance,
} from "@/services/social/youtube.service";
import {
  assessFeeAndRiskSignals,
  detectSocialPlatformFromUrl,
  promoteSocialResultToOpportunity,
} from "@/services/social/social-discovery.service";
import { YOUTUBE_ENDPOINT_UNIT_COSTS } from "@/lib/intelligence/providers/youtube";
import { evaluateBudgetThreshold } from "@/lib/intelligence/quotas/universal-quota";
import {
  normalizeProviderHttpError,
  scrubProviderSecrets,
} from "@/lib/intelligence/security/normalize-error";
import { SocialDiscoveryWorkspace } from "@/components/social/SocialDiscoveryWorkspace";
import { SUGGESTED_YOUTUBE_CHANNELS, type SocialDiscoveryBundle } from "@/types/social";

describe("Phase 9 YouTube Metadata Pre-Filter & Social Platform Adapters", () => {
  it("extracts canonical YouTube video IDs and ISO8601 durations cleanly", () => {
    expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(extractYouTubeVideoId("https://youtu.be/AbCdEfGh123")).toBe("AbCdEfGh123");
    expect(extractYouTubeVideoId("https://youtube.com/shorts/ZxCvBnM1234")).toBe(
      "ZxCvBnM1234"
    );
    expect(extractYouTubeVideoId("https://www.youtube.com/live/LiveId12345")).toBe(
      "LiveId12345"
    );
    expect(normalizeYouTubeVideoUrl("https://youtu.be/AbCdEfGh123")).toBe(
      "https://www.youtube.com/watch?v=AbCdEfGh123"
    );
    expect(
      buildTimestampedYouTubeUrl("https://www.youtube.com/watch?v=AbCdEfGh123", "02:15")
    ).toBe("https://www.youtube.com/watch?v=AbCdEfGh123&t=135s");
    expect(
      buildTimestampedYouTubeUrl("https://www.youtube.com/watch?v=AbCdEfGh123", "00:00")
    ).toBeNull();
    expect(
      buildTimestampedYouTubeUrl("https://www.youtube.com/watch?v=AbCdEfGh123", null)
    ).toBeNull();
    expect(extractYouTubeVideoId("https://example.com/watch?v=12345678")).toBeNull();

    expect(parseIso8601DurationSeconds("PT12M45S")).toBe(765);
    expect(parseIso8601DurationSeconds("PT1H2M5S")).toBe(3725);
    expect(parseIso8601DurationSeconds("invalid")).toBeNull();
  });

  it("parses public YouTube Atom XML feeds and filters out social wrappers for official URLs", () => {
    const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <entry>
    <yt:videoId>vidOpp12345</yt:videoId>
    <title>Top 5 Summer Internships 2027 — Apply Now</title>
    <published>2026-12-08T10:00:00+00:00</published>
    <author><name>Dev Careers</name></author>
    <media:description>Official Stripe link: https://boards.greenhouse.io/stripe and follow https://instagram.com/creator</media:description>
  </entry>
</feed>`;

    const entries = parseYouTubeAtomFeed(atom, "Fallback");
    expect(entries).toHaveLength(1);
    expect(entries[0]?.videoId).toBe("vidOpp12345");
    expect(entries[0]?.outboundUrls).toContain("https://boards.greenhouse.io/stripe");

    const officialOnly = filterOfficialCandidateUrls(entries[0]?.outboundUrls ?? []);
    expect(officialOnly).toEqual(["https://boards.greenhouse.io/stripe"]);
  });

  it("scores YouTube metadata pre-filter honestly and skips irrelevant/excluded content before AI", () => {
    const relevant = scoreYouTubeMetadataRelevance({
      title: "Google Summer of Code 2027 & Cloud Hackathon Apply Guide",
      description:
        "Check eligibility and deadline at https://summerofcode.withgoogle.com/",
      durationSeconds: 420,
      publishedAt: "2026-12-08T00:00:00Z",
      outboundUrls: ["https://summerofcode.withgoogle.com/"],
    });
    expect(relevant.relevant).toBe(true);
    expect(relevant.score).toBeGreaterThanOrEqual(35);
    expect(relevant.inferredDomains).toContain("hackathon");

    const irrelevantVlog = scoreYouTubeMetadataRelevance({
      title: "Day in my life vlog reaction video!",
      description: "Casual coffee vlog with friends",
      durationSeconds: 300,
      publishedAt: "2026-12-08T00:00:00Z",
      outboundUrls: [],
    });
    expect(irrelevantVlog.relevant).toBe(false);
    expect(irrelevantVlog.score).toBe(0);
  });

  it("enforces ethical scraping boundaries for LinkedIn/Instagram/X and supports public Telegram /s/ feeds", () => {
    expect(detectPortalAdapter("https://www.linkedin.com/posts/abc").preferredMethod).toBe(
      "manual_review"
    );
    expect(detectPortalAdapter("https://www.instagram.com/p/xyz").preferredMethod).toBe(
      "manual_review"
    );
    expect(detectPortalAdapter("https://t.me/s/oppsync_public").preferredMethod).toBe(
      "public_html"
    );
    expect(detectSocialPlatformFromUrl("https://t.me/s/dev_channel")).toBe("telegram");
    expect(detectSocialPlatformFromUrl("https://youtu.be/abc123456")).toBe("youtube");

    expect(isSocialOpportunityCandidateTitle("AWS Summit 2027 Registration Open")).toBe(true);
    expect(extractUrlsFromText("Visit https://careers.google.com/jobs!")).toEqual([
      "https://careers.google.com/jobs",
    ]);
  });

  it("renders SocialDiscoveryWorkspace separating Official Corroborated vs Quarantined Social Signals", () => {
    const sampleBundle: SocialDiscoveryBundle = {
      youtubeApiConfigured: false,
      youtubeAccessNote:
        "YOUTUBE_API_KEY is unset — OppSync uses public YouTube Atom XML feeds and oEmbed metadata pre-filtering safely.",
      preferences: {
        user_id: "u1",
        enable_youtube_discovery: true,
        enable_public_social_signals: true,
        youtube_metadata_prefilter: true,
        auto_cross_verify_official: true,
        prefer_multimodal_video: true,
        target_domains: ["internship", "hackathon", "event"],
        preferred_channels: [],
        excluded_keywords: ["vlog"],
        min_video_duration_sec: 30,
        max_video_duration_sec: 3600,
        notify_mode: "daily_digest",
        min_relevance_threshold: 35,
      },
      youtubeChannels: [],
      videosProcessed: [
        {
          id: "vp-1",
          user_id: "u1",
          channel_ref_id: null,
          video_id: "vid1",
          video_url: "https://www.youtube.com/watch?v=vid1",
          title: "Random Gaming Stream Reaction",
          channel_title: "Test",
          published_at: null,
          duration_seconds: 120,
          description_excerpt: null,
          prefilter_status: "skipped_irrelevant",
          prefilter_score: 0,
          prefilter_reason: "Excluded keyword",
          analysis_mode: "none",
          model_used: null,
          extracted_count: 0,
          timestamps_extracted: [],
          official_urls_found: [],
          error_detail: null,
          analyzed_at: null,
          created_at: "2026-12-09T00:00:00Z",
        },
      ],
      sources: [],
      agents: [],
      results: [
        {
          id: "sr-1",
          user_id: "u1",
          domain_type: "social",
          source_id: null,
          agent_id: null,
          saved_opportunity_id: null,
          external_listing_id: null,
          requisition_id: null,
          canonical_url: "https://summerofcode.withgoogle.com/",
          application_url: "https://summerofcode.withgoogle.com/",
          title: "Google Summer of Code 2027",
          company_name: "Google",
          role_category: "Open Source",
          employment_type: null,
          short_summary: "Cross-verified from YouTube developer announcement.",
          detailed_brief: null,
          location_text: "Remote",
          country: "Global",
          city: null,
          work_mode: "online",
          work_type: "unknown",
          duration_text: "12 weeks",
          stipend_text: "Stipend",
          stipend_min_numeric: null,
          currency: "USD",
          is_paid: true,
          posting_date: null,
          opening_date: null,
          deadline_date: "2027-03-31",
          deadline_at: null,
          deadline_precision: "date",
          verification_status: "officially_verified",
          registration_status: "open",
          publication_gate: "verified_open",
          eligibility_status: "eligible",
          eligibility_reasons: [],
          skill_match: {
            matchingRequired: ["Python"],
            matchingPreferred: [],
            missingRequired: [],
            missingPreferred: [],
            unconfirmedSkills: [],
            relevanceScore: 88,
            calculationExplanation: "Matched Python",
          },
          relevance_score: 88,
          relevance_explanation: "Cross-verified official organizer URL.",
          extracted_details: { domainFocus: "internship" },
          verification_evidence: [],
          change_classification: "newly_discovered",
          is_dismissed: false,
          is_viewed: false,
          last_verified_at: "2026-12-09T00:00:00Z",
          discovered_at: "2026-12-09T00:00:00Z",
          social_platform: "youtube",
          social_post_url: "https://www.youtube.com/watch?v=abc123",
          source_video_id: "abc123",
          source_video_timestamp: "02:15",
        },
        {
          id: "sr-2",
          user_id: "u1",
          domain_type: "social",
          source_id: null,
          agent_id: null,
          saved_opportunity_id: null,
          external_listing_id: null,
          requisition_id: null,
          canonical_url: "social://linkedin/unverified-123",
          application_url: null,
          title: "Unverified Hiring Post",
          company_name: "Stealth Org",
          role_category: "Internships",
          employment_type: null,
          short_summary: "Social post lacking official career link.",
          detailed_brief: null,
          location_text: null,
          country: null,
          city: null,
          work_mode: "unknown",
          work_type: "unknown",
          duration_text: null,
          stipend_text: null,
          stipend_min_numeric: null,
          currency: null,
          is_paid: false,
          posting_date: null,
          opening_date: null,
          deadline_date: null,
          deadline_at: null,
          deadline_precision: "unknown",
          verification_status: "partially_verified",
          registration_status: "unknown",
          publication_gate: "review_queue",
          eligibility_status: "unclear",
          eligibility_reasons: [],
          skill_match: {
            matchingRequired: [],
            matchingPreferred: [],
            missingRequired: [],
            missingPreferred: [],
            unconfirmedSkills: [],
            relevanceScore: null,
            calculationExplanation: "No skills",
          },
          relevance_score: 35,
          relevance_explanation: "Social signal only",
          extracted_details: { domainFocus: "internship" },
          verification_evidence: [],
          change_classification: "requires_review",
          is_dismissed: false,
          is_viewed: false,
          last_verified_at: null,
          discovered_at: "2026-12-09T00:00:00Z",
          social_platform: "linkedin",
          social_post_url: null,
          source_video_id: null,
          source_video_timestamp: null,
        },
      ],
      scanRuns: [],
      latestReport: null,
      suggestedYouTubeChannels: SUGGESTED_YOUTUBE_CHANNELS,
      summary: {
        totalYouTubeChannels: 0,
        activeYouTubeChannels: 0,
        videosEvaluated: 1,
        videosSkippedByPrefilter: 1,
        videosAnalyzedWithAi: 0,
        verifiedFromSocial: 1,
        needsOfficialVerification: 1,
        activeSocialSources: 0,
      },
    };

    render(<SocialDiscoveryWorkspace domainFilter="all" initialBundle={sampleBundle} />);
    expect(screen.getByText(/Public Atom \/ oEmbed Pre-Filter Active/i)).toBeInTheDocument();
    expect(screen.getByText(/Verified From Official Corroboration \(1\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Quarantined Review Queue — Awaiting Official Verification \(1\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Google Summer of Code 2027")).toBeInTheDocument();
    expect(screen.getByText("@ 02:15")).toBeInTheDocument();
    expect(screen.getByText(/Jump @ 02:15/i)).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abc123&t=135s"
    );
    expect(screen.getByText("Unverified Hiring Post")).toBeInTheDocument();
  });

  it("classifies free vs mandatory-paid vs suspicious opportunities accurately", () => {
    const baseCandidate = {
      title: "AI Workshop",
      organization: "Example Org",
      category: "Workshops",
      subcategory: null,
      shortDescription: "Free to attend hands-on ML session",
      detailedBrief: {
        overview: null,
        eligibilitySummary: null,
        requiredSkillsSummary: null,
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
      detailedDescription: null,
      officialWebsite: "https://example.org/workshop",
      applicationUrl: "https://example.org/workshop",
      sourceUrls: [],
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
      importantDates: [],
      location: null,
      participationMode: "online" as const,
      stipend: null,
      salary: null,
      prize: null,
      registrationFee: null,
      isFree: true,
      currency: null,
      travelSupport: null,
      accommodationSupport: null,
      duration: null,
      teamSize: null,
      rounds: [],
      applicationInstructions: [],
      submissionRequirements: [],
      contactInfo: null,
      tags: [],
      missingFields: [],
      warnings: [],
      aiRecommendations: [],
    };

    const freeEval = assessFeeAndRiskSignals({
      candidate: baseCandidate,
      primaryUrl: "https://example.org/workshop",
    });
    expect(freeEval.feeClassification).toBe("free");
    expect(freeEval.isSuspicious).toBe(false);

    const paidEval = assessFeeAndRiskSignals({
      candidate: {
        ...baseCandidate,
        isFree: false,
        shortDescription: "Mandatory registration fee Rs. 499 required",
        registrationFee: "Rs. 499",
      },
      primaryUrl: "https://example.org/workshop",
    });
    expect(paidEval.feeClassification).toBe("mandatory_paid");
    expect(paidEval.riskFlags).toContain("mandatory_fee_detected");

    const scamEval = assessFeeAndRiskSignals({
      candidate: {
        ...baseCandidate,
        shortDescription: "Pay via UPI now and send screenshot on WhatsApp only",
      },
      primaryUrl: "https://bit.ly/fake-intern",
    });
    expect(scamEval.isSuspicious).toBe(true);
    expect(scamEval.riskFlags).toContain("suspicious_url_pattern");
    expect(scamEval.riskFlags).toContain("urgent_payment_or_scam_language");
  });

  it("enforces YouTube endpoint unit accounting, quota thresholds, and secret redaction", () => {
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS["channels.list"]).toBe(1);
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS["playlistItems.list"]).toBe(1);
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS["videos.list"]).toBe(1);
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS["search.list"]).toBe(100);
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS.atom_rss).toBe(0);
    expect(YOUTUBE_ENDPOINT_UNIT_COSTS.oembed).toBe(0);

    expect(evaluateBudgetThreshold({ used: 8600, limit: 10000 }).status).toBe("throttle_85");
    expect(evaluateBudgetThreshold({ used: 10000, limit: 10000 }).allowed).toBe(false);

    const ytErr = normalizeProviderHttpError({
      provider: "youtube",
      status: 403,
      rawBody: '{"error":{"errors":[{"reason":"quotaExceeded"}]}}',
    });
    expect(ytErr.code).toBe("DAILY_QUOTA_EXHAUSTED");

    const redacted = scrubProviderSecrets(
      "Failed with AIzaSyDummySecretValue1234567890 and gsk_DummySecretValue12345678"
    );
    expect(redacted).not.toContain("AIzaSyDummy");
    expect(redacted).not.toContain("gsk_Dummy");
  });

  it("enforces requires_review and preserves unverified status when quarantined social results are saved", async () => {
    const insertedOpps: Array<Record<string, unknown>> = [];
    const mockSupabase = {
      from(table: string) {
        if (table === "discovery_results") {
          return {
            select() { return this; },
            eq() { return this; },
            single() {
              return Promise.resolve({
                data: {
                  id: "sr-quarantined",
                  user_id: "u1",
                  domain_type: "social",
                  saved_opportunity_id: null,
                  canonical_url: "social://linkedin/unverified-99",
                  application_url: null,
                  title: "Unverified Social Rumor",
                  company_name: "Unknown Org",
                  role_category: "Internships",
                  short_summary: "Unverified social claim.",
                  location_text: null,
                  work_mode: "unknown",
                  deadline_date: null,
                  deadline_precision: "unknown",
                  stipend_text: null,
                  is_paid: false,
                  fee_classification: "unknown",
                  verification_status: "unverified",
                  registration_status: "unknown",
                  publication_gate: "review_queue",
                  eligibility_status: "unclear",
                  eligibility_reasons: [],
                  skill_match: {},
                  relevance_score: 30,
                  social_platform: "linkedin",
                  social_post_url: "https://linkedin.com/posts/demo",
                  extracted_details: {},
                  last_verified_at: null,
                },
              });
            },
            update() {
              return {
                eq() { return this; },
              };
            },
          };
        }
        if (table === "opportunity_categories") {
          return {
            select() { return this; },
            eq() { return this; },
            limit() { return this; },
            maybeSingle() { return Promise.resolve({ data: { id: "cat-1" } }); },
          };
        }
        if (table === "opportunities") {
          return {
            insert(payload: Record<string, unknown>) {
              insertedOpps.push(payload);
              return this;
            },
            select() { return this; },
            single() { return Promise.resolve({ data: { id: "opp-1" }, error: null }); },
          };
        }
        return {};
      },
    } as never;

    const promoted = await promoteSocialResultToOpportunity(
      mockSupabase,
      "u1",
      "sr-quarantined"
    );
    expect(promoted.opportunityId).toBe("opp-1");
    expect(insertedOpps).toHaveLength(1);
    expect(insertedOpps[0]?.verification_status).toBe("unverified");
    expect(insertedOpps[0]?.registration_status).toBe("unknown");
    expect(insertedOpps[0]?.eligibility_status).toBe("unclear");
    expect(insertedOpps[0]?.requires_review).toBe(true);
    expect(insertedOpps[0]?.priority).toBe("medium");
  });
});
