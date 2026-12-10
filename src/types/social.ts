import type {
  DiscoveryAgentRecord,
  DiscoveryReportRecord,
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  SourceScanRunRecord,
} from "@/types/internships";

export type SocialPlatform =
  | "youtube"
  | "linkedin"
  | "instagram"
  | "telegram"
  | "x"
  | "community"
  | "poster"
  | "text";

export type YouTubeChannelCategory =
  | "internships"
  | "hackathons"
  | "events"
  | "tech_news"
  | "career_creator"
  | "official_company"
  | "mixed";

export interface SocialMonitoringPreferencesRecord {
  user_id: string;
  enable_youtube_discovery: boolean;
  enable_public_social_signals: boolean;
  youtube_metadata_prefilter: boolean;
  auto_cross_verify_official: boolean;
  prefer_multimodal_video: boolean;
  target_domains: string[];
  preferred_channels: string[];
  excluded_keywords: string[];
  min_video_duration_sec: number;
  max_video_duration_sec: number;
  notify_mode: "instant" | "daily_digest" | "weekly" | "muted";
  min_relevance_threshold: number;
  updated_at?: string;
}

export interface YouTubeChannelRecord {
  id: string;
  user_id: string;
  followed_org_id: string | null;
  discovery_source_id: string | null;
  channel_id: string | null;
  channel_handle: string | null;
  channel_name: string;
  channel_url: string;
  rss_feed_url: string | null;
  thumbnail_url?: string | null;
  uploads_playlist_id?: string | null;
  priority_level?: number;
  custom_keywords?: string[];
  category: YouTubeChannelCategory;
  target_domain_scope: string[];
  scan_frequency: "hourly" | "every_6h" | "every_12h" | "daily" | "weekly" | "manual";
  status: "active" | "paused" | "limited_access" | "error";
  prefer_video_ai: boolean;
  last_video_id: string | null;
  last_processed_video_id?: string | null;
  last_scanned_at: string | null;
  last_successful_scan_at?: string | null;
  next_scheduled_scan_at: string | null;
  videos_evaluated_count: number;
  opportunities_extracted_count: number;
  source_health_notes: string | null;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface YouTubeVideoProcessedRecord {
  id: string;
  user_id: string;
  channel_ref_id: string | null;
  video_id: string;
  video_url: string;
  title: string;
  channel_title: string | null;
  published_at: string | null;
  duration_seconds: number | null;
  description_excerpt: string | null;
  prefilter_status:
    | "relevant"
    | "skipped_irrelevant"
    | "analyzed"
    | "quota_deferred"
    | "error";
  prefilter_score: number;
  prefilter_reason: string | null;
  analysis_mode: "none" | "metadata_text" | "gemini_video_multimodal";
  analysis_method?:
    | "none"
    | "gemini_video_multimodal"
    | "metadata_and_captions"
    | "metadata_text"
    | "manual_transcript";
  thumbnail_url?: string | null;
  model_used: string | null;
  extracted_count: number;
  timestamps_extracted: Array<{
    timestamp: string;
    title: string;
    officialUrl: string | null;
  }>;
  official_urls_found: string[];
  error_detail: string | null;
  analyzed_at: string | null;
  created_at: string;
}

export interface SocialDiscoveryResultRecord extends DiscoveryResultRecord {
  social_platform?: string | null;
  social_post_url?: string | null;
  source_video_id?: string | null;
  source_video_timestamp?: string | null;
  fee_classification?: "free" | "optional_paid" | "mandatory_paid" | "unknown";
  risk_flags?: string[];
  evidence_freshness_at?: string | null;
}

export interface SuggestedYouTubeChannel {
  channelName: string;
  channelHandle: string;
  channelUrl: string;
  category: YouTubeChannelCategory;
  note: string;
}

export const SUGGESTED_YOUTUBE_CHANNELS: SuggestedYouTubeChannel[] = [
  {
    channelName: "Google for Developers",
    channelHandle: "@GoogleDevelopers",
    channelUrl: "https://www.youtube.com/@GoogleDevelopers",
    category: "official_company",
    note: "Official Google developer events, GSoC & AI announcements",
  },
  {
    channelName: "AWS Developers",
    channelHandle: "@AWSDevelopers",
    channelUrl: "https://www.youtube.com/@AWSDevelopers",
    category: "official_company",
    note: "Official AWS Summits, Cloud Clubs & developer workshops",
  },
  {
    channelName: "Microsoft Developer",
    channelHandle: "@MicrosoftDeveloper",
    channelUrl: "https://www.youtube.com/@MicrosoftDeveloper",
    category: "official_company",
    note: "Imagine Cup, Microsoft Build/Reactor & student programs",
  },
  {
    channelName: "GitHub",
    channelHandle: "@GitHub",
    channelUrl: "https://www.youtube.com/@GitHub",
    category: "events",
    note: "GitHub Universe, Octernships & open-source community events",
  },
];

export interface SocialDiscoveryBundle {
  youtubeApiConfigured: boolean;
  youtubeAccessNote: string;
  youtubeQuota?: {
    unitsUsedToday: number;
    dailyLimitUnits: number;
    pctUsed: number;
    status: string;
  };
  recentJobs?: Array<{
    id: string;
    job_type: string;
    status: string;
    current_stage: string;
    results_count: number;
    error_detail: string | null;
    created_at: string;
    completed_at: string | null;
  }>;
  preferences: SocialMonitoringPreferencesRecord;
  youtubeChannels: YouTubeChannelRecord[];
  videosProcessed: YouTubeVideoProcessedRecord[];
  sources: DiscoverySourceRecord[];
  agents: DiscoveryAgentRecord[];
  results: SocialDiscoveryResultRecord[];
  scanRuns: SourceScanRunRecord[];
  latestReport: DiscoveryReportRecord | null;
  suggestedYouTubeChannels: SuggestedYouTubeChannel[];
  summary: {
    totalYouTubeChannels: number;
    activeYouTubeChannels: number;
    videosEvaluated: number;
    videosSkippedByPrefilter: number;
    videosAnalyzedWithAi: number;
    verifiedFromSocial: number;
    needsOfficialVerification: number;
    activeSocialSources: number;
  };
}
