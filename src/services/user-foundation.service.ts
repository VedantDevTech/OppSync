import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { WorkspaceUserBundle } from "@/types/database";
import type { OnboardingInput } from "@/lib/validation/onboarding";

export async function getCurrentWorkspaceUser(): Promise<{
  isConfigured: boolean;
  userId: string | null;
  email: string | null;
  bundle: WorkspaceUserBundle;
}> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      isConfigured: false,
      userId: null,
      email: null,
      bundle: {
        profile: null,
        careerProfile: null,
        userPreferences: null,
        notificationPreferences: null,
      },
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      isConfigured: true,
      userId: null,
      email: null,
      bundle: {
        profile: null,
        careerProfile: null,
        userPreferences: null,
        notificationPreferences: null,
      },
    };
  }

  const [profileRes, careerRes, prefsRes, notifRes] = await Promise.all([
    supabase.from("user_profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("career_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("notification_preferences")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return {
    isConfigured: true,
    userId: user.id,
    email: user.email ?? null,
    bundle: {
      profile: profileRes.data ?? null,
      careerProfile: careerRes.data ?? null,
      userPreferences: prefsRes.data ?? null,
      notificationPreferences: notifRes.data ?? null,
    },
  };
}

export async function saveOnboardingAndProfile(
  userId: string,
  email: string,
  input: OnboardingInput
) {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const profilePayload = {
    id: userId,
    email,
    full_name: input.fullName || null,
    avatar_url: input.avatarUrl || null,
    country: input.country || null,
    city: input.city || null,
    timezone: input.timezone || "UTC",
    onboarding_step: input.onboardingStep,
    onboarding_completed: input.onboardingCompleted,
  };

  const careerPayload = {
    user_id: userId,
    education_level: input.educationLevel || null,
    degree: input.degree || null,
    institution: input.institution || null,
    academic_year: input.academicYear || null,
    graduation_year: input.graduationYear ?? null,
    academic_score: input.academicScore || null,
    professional_status: input.professionalStatus || null,
    career_interests: input.careerInterests,
    existing_skills: input.existingSkills,
    preferred_opportunities: input.preferredOpportunities,
    learning_goals: input.learningGoals,
  };

  const prefsPayload = {
    user_id: userId,
    theme: "light" as const,
    preferred_city: input.preferredCity || null,
    preferred_states: input.preferredStates,
    remote_opportunities: input.remoteOpportunities,
    national_opportunities: input.nationalOpportunities,
    international_online: input.internationalOnline,
    travel_preference: input.travelPreference || null,
  };

  const notifPayload = {
    user_id: userId,
    email_enabled: input.emailEnabled,
    in_app_enabled: input.inAppEnabled,
    web_push_enabled: input.webPushEnabled,
    daily_briefing_time: input.dailyBriefingTime,
    preferred_timezone: input.preferredTimezone || input.timezone || "UTC",
    quiet_hours_start: input.quietHoursStart || null,
    quiet_hours_end: input.quietHoursEnd || null,
  };

  const [pRes, cRes, upRes, npRes] = await Promise.all([
    supabase.from("user_profiles").upsert(profilePayload, { onConflict: "id" }),
    supabase
      .from("career_profiles")
      .upsert(careerPayload, { onConflict: "user_id" }),
    supabase
      .from("user_preferences")
      .upsert(prefsPayload, { onConflict: "user_id" }),
    supabase
      .from("notification_preferences")
      .upsert(notifPayload, { onConflict: "user_id" }),
  ]);

  const firstError = pRes.error || cRes.error || upRes.error || npRes.error;
  if (firstError) {
    throw new Error(firstError.message);
  }

  await supabase.from("audit_logs").insert({
    user_id: userId,
    action: input.onboardingCompleted
      ? "onboarding_completed"
      : "profile_preferences_updated",
    entity_type: "user_profiles",
    entity_id: userId,
    metadata: { step: input.onboardingStep },
  });
}
