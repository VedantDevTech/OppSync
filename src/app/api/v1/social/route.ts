import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { socialPreferencesSchema } from "@/lib/validation/social";
import { getSocialDiscoveryBundle } from "@/services/social/social-discovery.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const bundle = await getSocialDiscoveryBundle(auth.supabase, auth.user.id);
  return NextResponse.json({ data: bundle });
}

export async function PUT(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = socialPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (d.enableYouTubeDiscovery !== undefined)
    patch.enable_youtube_discovery = d.enableYouTubeDiscovery;
  if (d.enablePublicSocialSignals !== undefined)
    patch.enable_public_social_signals = d.enablePublicSocialSignals;
  if (d.youtubeMetadataPrefilter !== undefined)
    patch.youtube_metadata_prefilter = d.youtubeMetadataPrefilter;
  if (d.autoCrossVerifyOfficial !== undefined)
    patch.auto_cross_verify_official = d.autoCrossVerifyOfficial;
  if (d.preferMultimodalVideo !== undefined)
    patch.prefer_multimodal_video = d.preferMultimodalVideo;
  if (d.targetDomains !== undefined) patch.target_domains = d.targetDomains;
  if (d.preferredChannels !== undefined) patch.preferred_channels = d.preferredChannels;
  if (d.excludedKeywords !== undefined) patch.excluded_keywords = d.excludedKeywords;
  if (d.minVideoDurationSec !== undefined)
    patch.min_video_duration_sec = d.minVideoDurationSec;
  if (d.maxVideoDurationSec !== undefined)
    patch.max_video_duration_sec = d.maxVideoDurationSec;
  if (d.notifyMode !== undefined) patch.notify_mode = d.notifyMode;
  if (d.minRelevanceThreshold !== undefined)
    patch.min_relevance_threshold = d.minRelevanceThreshold;

  const { data, error } = await auth.supabase
    .from("social_monitoring_preferences")
    .upsert(patch, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}
