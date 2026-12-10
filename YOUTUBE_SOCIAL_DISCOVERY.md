# OppSync — YouTube & Public Social Media Discovery (`YOUTUBE_SOCIAL_DISCOVERY.md`)

> Last Updated: Phase 9 (`2026-12-10`)

## 1. Architecture Overview

Phase 9 extends OppSync's unified Phase 6–8 discovery architecture and Phase 8.5 capability-based multi-API router (`discovery_sources`, `discovery_results` with `domain_type = 'social'`, `discovery_result_sources`, `discovery_jobs`, `discovery_reports`, `followed_organizations`) without creating a separate siloed engine or adding extra sidebar links beyond the 12 primary modules.

Activated directly inside:
- `/ai-intelligence` (Overview, Discover, YouTube, LinkedIn, Instagram, Followed Sources, Review Queue, Discovery History, Monitoring Settings)
- `/internships?section=social-discovery`
- `/hackathons?section=social-discovery`
- `/events?section=social-discovery`
- `/dashboard` (Social Media & YouTube Discovery summary widget)

## 2. RSS-First, Quota-Aware YouTube Discovery Pipeline (`src/services/social/youtube.service.ts`)

1. **RSS-First Channel Polling (`fetchYouTubeChannelRecentVideos`):**
   - Step 1 polls the public YouTube Atom XML feed (`https://www.youtube.com/feeds/videos.xml?channel_id=...`, **`0` YouTube API units**).
   - Step 2 compares discovered video IDs against `youtube_videos_processed` (`unique (user_id, video_id)`); unchanged feeds skip `videos.list` completely (**`0` units consumed**).
   - Step 3 calls batched `videos.list` (`1` unit total for up to `50` new unseen videos) ONLY when new uploads appear, falling back to `playlistItems.list` (`1` unit) + `videos.list` (`1` unit) ONLY if Atom XML is missing or unreachable.
   - `search.list` (`100` units) is strictly reserved for explicit user search inside `/api/v1/social/youtube/search`, cached via `search_cache`, and automatically fails over to `Serper`/`Tavily` when YouTube daily unit usage crosses `85%`.
2. **YouTube Data API v3 Quota Integration (`src/lib/intelligence/providers/youtube` & `universal-quota.ts`):**
   - Registered under `provider_capabilities` & `provider_quota_definitions` (`YOUTUBE_DAILY_QUOTA_UNITS=10000` default planning budget).
   - Tracks `channels.list=1`, `playlistItems.list=1`, `videos.list=1`, `search.list=100`, `atom_rss=0`, `oembed=0` in `/settings` -> Multi-API Control Center (clearly flagged as locally estimated usage).
3. **Deterministic Pre-Filter (`scoreYouTubeMetadataRelevance`):**
   - Evaluates title, description, excluded keywords, channel custom keywords, duration bounds, and outbound official URLs **before** AI invocation.
4. **Hybrid Video / Roundup Extraction (`extractOpportunitiesFromYouTubeVideo`):**
   - When enabled and within Gemini limits, tries multimodal `fileData: { fileUri, mimeType: "video/mp4" }` extraction capturing multi-opportunity roundups (`1..15` items) + genuine timestamps (`null` when absent).
   - Falls back cleanly to public YouTube captions (`fetchPublicYouTubeCaptionsText`) + metadata + Phase 8.5 `executeRoutedStructuredAi` (`Groq` primary -> `Gemini` fallback) whenever multimodal is disabled, unsupported on current tier, or rate-limited.

## 3. Multi-API Social Signals, Scam/Fee Filtering & Official Cross-Verification (`src/services/social/social-discovery.service.ts`)

- **Permitted Public Indexed Social Signals (`runAutonomousSocialDiscovery`):** Uses Phase 8.5 `executeRoutedSearch` (`Serper` targeted public index -> `Tavily`/`Exa` fallback) for LinkedIn (`site:linkedin.com/posts OR site:linkedin.com/jobs`) and Instagram (`site:instagram.com`) public announcements, plus `executeRoutedPageExtraction` (`http_cheerio -> Firecrawl`) and `executeRoutedStructuredAi` (`Groq -> Gemini`).
- **Strict Access Boundaries:** Never bypasses authentication, private Instagram/LinkedIn accounts, or CAPTCHAs; unsupported/login-walled direct URLs trigger `limited_access_paste_required` so users can paste text or upload posters cleanly.
- **Scam Risk & Fee Filtering (`assessFeeAndRiskSignals`):** Classifies `fee_classification` (`free`, `optional_paid`, `mandatory_paid`, `unknown`) and `risk_flags` (`suspicious_url_pattern`, `urgent_payment_or_scam_language`, `mandatory_fee_detected`), keeping mandatory-paid and suspicious items out of the verified free feed.
- **Cross-Platform Deduplication & Official Gate:** Deduplicates across YouTube/LinkedIn/Instagram/Telegram via `application_url`, `canonical_url`, and normalized `(organization + title)`, merging evidence into `discovery_result_sources`. Social URLs alone never unlock `verified_open`.
