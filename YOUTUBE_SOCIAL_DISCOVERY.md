# OppSync — YouTube & Public Social Media Discovery (`YOUTUBE_SOCIAL_DISCOVERY.md`)

> Last Updated: Phase 9 (`2026-12-09`)

## 1. Architecture Overview

Phase 9 extends OppSync's unified Phase 6–8 discovery infrastructure (`discovery_sources`, `discovery_results` with `domain_type = 'social'`, `discovery_jobs`, `followed_organizations`) without creating a separate siloed engine or adding extra sidebar links beyond the 12 primary modules.

Activated directly inside:
- `/internships?section=social-discovery`
- `/hackathons?section=social-discovery`
- `/events?section=social-discovery`
- `/ai-intelligence` (Phase 9 interactive workspace card)

## 2. Token-Efficient YouTube Discovery Pipeline (`src/services/social/youtube.service.ts`)

1. **Dual-Mode Channel & Video Retrieval:**
   - **YouTube Data API v3** (`YOUTUBE_API_KEY`, strictly server-side): queries `channels.list`, `playlistItems`, and `videos.list` (`snippet`, `contentDetails`).
   - **Public Atom XML & oEmbed Fallback:** When `YOUTUBE_API_KEY` is unset, resolves public channel `UC...` IDs and monitors `https://www.youtube.com/feeds/videos.xml?channel_id=...` plus YouTube oEmbed/watch metadata safely, clearly surfacing this mode in the UI.
2. **Deterministic Pre-Filter (`scoreYouTubeMetadataRelevance`):**
   - Deduplicates against `youtube_videos_processed` (`unique (user_id, video_id)`).
   - Evaluates video title, description keywords, excluded keywords (`vlog`, `reaction`, etc.), duration bounds, and outbound official URLs **before** invoking Gemini, skipping non-opportunity videos at `0` Gemini token cost (`prefilter_status = 'skipped_irrelevant'`).
3. **Hybrid Video / Roundup Extraction (`extractOpportunitiesFromYouTubeVideo`):**
   - When enabled and within free-tier `20 RPD` caps (`gemini-4-hydrogen`, fallback `gemini-3.8-flash` / `gemini-3.6-flash` / `gemini-3-flash`), invokes multimodal `fileData: { fileUri, mimeType: "video/mp4" }` extraction capturing multi-opportunity roundups (`1..15` items) + video timestamps (`mm:ss`).
   - Gracefully degrades to primary `gemini-3.5-flash-lite` structured text extraction (`analysis_mode = 'metadata_text'`) over video metadata + retrieved outbound official pages when video model quotas are exhausted or unavailable.

## 3. Ethical Social Media & Mandatory Official Cross-Verification (`src/services/social/social-discovery.service.ts`)

- **Strict Scraping Ethics:** Never bypasses login walls, private Instagram/LinkedIn accounts, or anti-bot restrictions. LinkedIn/Instagram/X URLs trigger `limited_access_paste_required`, guiding users to paste public announcement text or upload a poster/screenshot image (`<= 10 MB`). Public Telegram web previews (`t.me/s/<channel>`) and RSS/Atom feeds are retrieved safely via SSRF checks (`src/lib/security/ssrf.ts`).
- **Mandatory Official Cross-Verification Gate:** A YouTube link or social media post URL **never** unlocks `verified_open` on its own. Extracted candidates without verifiable official organizer URL corroboration stay quarantined inside `review_queue` (`partially_verified` / `unverified`) until confirmed or explicitly saved by the user.
