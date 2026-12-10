import { z } from "zod";

export const socialPreferencesSchema = z.object({
  enableYouTubeDiscovery: z.boolean().optional(),
  enablePublicSocialSignals: z.boolean().optional(),
  youtubeMetadataPrefilter: z.boolean().optional(),
  autoCrossVerifyOfficial: z.boolean().optional(),
  preferMultimodalVideo: z.boolean().optional(),
  targetDomains: z
    .array(z.enum(["internship", "hackathon", "event"]))
    .min(1)
    .max(3)
    .optional(),
  preferredChannels: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  excludedKeywords: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  minVideoDurationSec: z.number().int().min(0).max(3600).optional(),
  maxVideoDurationSec: z.number().int().min(60).max(21600).optional(),
  notifyMode: z.enum(["instant", "daily_digest", "weekly", "muted"]).optional(),
  minRelevanceThreshold: z.number().int().min(0).max(100).optional(),
});

export const addYouTubeChannelSchema = z.object({
  channelUrl: z.string().trim().min(2).max(1000),
  channelName: z.string().trim().min(2).max(140).optional(),
  category: z
    .enum([
      "internships",
      "hackathons",
      "events",
      "tech_news",
      "career_creator",
      "official_company",
      "mixed",
    ])
    .default("mixed"),
  targetDomainScope: z
    .array(z.enum(["internship", "hackathon", "event"]))
    .min(1)
    .max(3)
    .default(["internship", "hackathon", "event"]),
  scanFrequency: z
    .enum(["hourly", "every_6h", "every_12h", "daily", "weekly", "manual"])
    .default("daily"),
  priorityLevel: z.number().int().min(1).max(10).default(5),
  customKeywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  preferVideoAi: z.boolean().default(true),
  runInitialScan: z.boolean().default(false),
});

export const updateYouTubeChannelSchema = z.object({
  action: z.enum(["scan_now", "pause", "resume", "update"]),
  scanFrequency: z
    .enum(["hourly", "every_6h", "every_12h", "daily", "weekly", "manual"])
    .optional(),
  priorityLevel: z.number().int().min(1).max(10).optional(),
  customKeywords: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  preferVideoAi: z.boolean().optional(),
});

export const youtubeSearchSchema = z.object({
  query: z.string().trim().min(2).max(200),
  type: z.enum(["video", "channel"]).default("video"),
  maxResults: z.number().int().min(1).max(10).default(6),
});

export const socialImportSchema = z.object({
  inputType: z.enum(["youtube_video", "social_url", "announcement_text", "poster_image"]),
  url: z.string().trim().url().max(1200).optional().nullable(),
  platformHint: z
    .enum([
      "youtube",
      "linkedin",
      "instagram",
      "telegram",
      "x",
      "community",
      "poster",
      "text",
    ])
    .optional(),
  targetDomainHint: z.enum(["auto", "internship", "hackathon", "event"]).default("auto"),
  rawText: z.string().trim().min(10).max(25000).optional().nullable(),
  imageBase64: z.string().max(14_500_000).optional().nullable(),
  imageMimeType: z.string().max(100).optional().nullable(),
  imageFileName: z.string().max(240).optional().nullable(),
  preferMultimodalVideo: z.boolean().default(true),
});

export const socialSourceCreateSchema = z.object({
  url: z.string().trim().url().max(1000),
  organizationName: z.string().trim().min(2).max(120).optional(),
  customInstructions: z.string().trim().max(1000).optional(),
  scanFrequency: z
    .enum(["hourly", "every_6h", "every_12h", "daily", "weekly", "manual"])
    .default("daily"),
  runTestScan: z.boolean().default(true),
});

export const socialResultActionSchema = z.object({
  action: z.enum(["save_to_tracker", "reverify", "dismiss"]),
  alsoCreateCalendar: z.boolean().optional(),
  alsoCreateReminders: z.boolean().optional(),
});
