"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Plus, Upload, X } from "lucide-react";
import { AiSettingsPanel } from "@/components/settings/AiSettingsPanel";
import { ApiControlCenter } from "@/components/settings/ApiControlCenter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createClient } from "@/lib/supabase/client";
import {
  CAREER_INTEREST_OPTIONS,
  OPPORTUNITY_PREFERENCE_OPTIONS,
  type OnboardingInput,
} from "@/lib/validation/onboarding";
import type { WorkspaceUserBundle } from "@/types/database";
import { cn } from "@/lib/utils";

interface SettingsFormProps {
  bundle: WorkspaceUserBundle;
  userId: string;
  userEmail: string;
}

export function SettingsForm({ bundle, userId, userEmail }: SettingsFormProps) {
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [skillInput, setSkillInput] = React.useState("");
  const [goalInput, setGoalInput] = React.useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(
    bundle.userPreferences?.sidebar_collapsed ?? false
  );

  const [form, setForm] = React.useState<OnboardingInput>({
    fullName: bundle.profile?.full_name ?? "",
    avatarUrl: bundle.profile?.avatar_url ?? "",
    country: bundle.profile?.country ?? "",
    city: bundle.profile?.city ?? "",
    timezone: bundle.profile?.timezone ?? "UTC",
    educationLevel: bundle.careerProfile?.education_level ?? "",
    degree: bundle.careerProfile?.degree ?? "",
    institution: bundle.careerProfile?.institution ?? "",
    academicYear: bundle.careerProfile?.academic_year ?? "",
    graduationYear: bundle.careerProfile?.graduation_year ?? null,
    academicScore: bundle.careerProfile?.academic_score ?? "",
    professionalStatus: bundle.careerProfile?.professional_status ?? "",
    careerInterests: bundle.careerProfile?.career_interests ?? [],
    existingSkills: (bundle.careerProfile?.existing_skills ?? []).map((s) => ({
      name: s.name,
      proficiency:
        s.proficiency === "Beginner" ||
        s.proficiency === "Intermediate" ||
        s.proficiency === "Advanced" ||
        s.proficiency === "Expert"
          ? s.proficiency
          : undefined,
    })),
    preferredOpportunities: bundle.careerProfile?.preferred_opportunities ?? [],
    learningGoals: bundle.careerProfile?.learning_goals ?? [],
    preferredCity: bundle.userPreferences?.preferred_city ?? "",
    preferredStates: bundle.userPreferences?.preferred_states ?? [],
    remoteOpportunities: bundle.userPreferences?.remote_opportunities ?? true,
    nationalOpportunities: bundle.userPreferences?.national_opportunities ?? true,
    internationalOnline: bundle.userPreferences?.international_online ?? true,
    travelPreference: bundle.userPreferences?.travel_preference ?? "",
    emailEnabled: bundle.notificationPreferences?.email_enabled ?? true,
    inAppEnabled: bundle.notificationPreferences?.in_app_enabled ?? true,
    webPushEnabled: bundle.notificationPreferences?.web_push_enabled ?? false,
    dailyBriefingTime:
      bundle.notificationPreferences?.daily_briefing_time ?? "08:30",
    preferredTimezone:
      bundle.notificationPreferences?.preferred_timezone ?? "UTC",
    quietHoursStart:
      bundle.notificationPreferences?.quiet_hours_start ?? "23:00",
    quietHoursEnd: bundle.notificationPreferences?.quiet_hours_end ?? "07:00",
    onboardingStep: bundle.profile?.onboarding_step ?? 9,
    onboardingCompleted: bundle.profile?.onboarding_completed ?? true,
  });

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatusMessage({
        type: "error",
        text: "Avatar image must be 2 MB or smaller.",
      });
      return;
    }

    const supabase = createClient();
    if (!supabase) return;

    setUploadingAvatar(true);
    setStatusMessage(null);
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `${userId}/avatar-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true });

    if (error) {
      setStatusMessage({
        type: "error",
        text: `Avatar upload failed (${error.message}). You can also paste an image URL below.`,
      });
      setUploadingAvatar(false);
      return;
    }

    const { data: signed } = await supabase.storage
      .from("avatars")
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signed?.signedUrl) {
      setForm((prev) => ({ ...prev, avatarUrl: signed.signedUrl }));
      setStatusMessage({
        type: "success",
        text: "Profile image uploaded to private storage. Click Save Settings to persist.",
      });
    }
    setUploadingAvatar(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      const [onbRes, sbRes] = await Promise.all([
        fetch("/api/v1/onboarding", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }),
        fetch("/api/v1/preferences/sidebar", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sidebarCollapsed }),
        }),
      ]);

      if (!onbRes.ok || !sbRes.ok) {
        throw new Error("Failed to save settings.");
      }
      setStatusMessage({
        type: "success",
        text: "All profile, career, notification, and workspace settings saved.",
      });
      router.refresh();
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">
            Settings &amp; Preferences
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Signed in as {userEmail}. Changes persist directly to Supabase
            PostgreSQL and remain private by default.
          </p>
        </div>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Save All Settings
        </Button>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-2 rounded-lg border p-3.5 text-xs",
            statusMessage.type === "success"
              ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
              : "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]"
          )}
        >
          {statusMessage.type === "success" && (
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Identity & Location */}
        <Card>
          <CardHeader>
            <CardTitle>Personal Profile &amp; Location</CardTitle>
            <CardDescription>
              Name, profile photo, city, country, and timezone.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="set-name">Full name</Label>
              <Input
                id="set-name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-avatar">Profile image URL</Label>
              <div className="flex gap-2">
                <Input
                  id="set-avatar"
                  value={form.avatarUrl}
                  onChange={(e) =>
                    setForm({ ...form, avatarUrl: e.target.value })
                  }
                  placeholder="https://..."
                />
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]">
                  {uploadingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleAvatarUpload}
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-city">City</Label>
                <Input
                  id="set-city"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-country">Country</Label>
                <Input
                  id="set-country"
                  value={form.country}
                  onChange={(e) =>
                    setForm({ ...form, country: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="set-tz">Timezone</Label>
              <Input
                id="set-tz"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Education */}
        <Card>
          <CardHeader>
            <CardTitle>Education &amp; Career Status</CardTitle>
            <CardDescription>
              Used for future eligibility matching and personalization.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="set-edu">Education level</Label>
              <Input
                id="set-edu"
                value={form.educationLevel}
                onChange={(e) =>
                  setForm({ ...form, educationLevel: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-deg">Degree</Label>
              <Input
                id="set-deg"
                value={form.degree}
                onChange={(e) => setForm({ ...form, degree: e.target.value })}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="set-inst">Institution</Label>
              <Input
                id="set-inst"
                value={form.institution}
                onChange={(e) =>
                  setForm({ ...form, institution: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-ay">Academic year</Label>
              <Input
                id="set-ay"
                value={form.academicYear}
                onChange={(e) =>
                  setForm({ ...form, academicYear: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="set-gy">Graduation year</Label>
              <Input
                id="set-gy"
                type="number"
                value={form.graduationYear ?? ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    graduationYear: e.target.value
                      ? Number(e.target.value)
                      : null,
                  })
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="set-status">Professional status</Label>
              <Input
                id="set-status"
                value={form.professionalStatus}
                onChange={(e) =>
                  setForm({ ...form, professionalStatus: e.target.value })
                }
              />
            </div>
          </CardContent>
        </Card>

        {/* Interests, Skills & Goals */}
        <Card>
          <CardHeader>
            <CardTitle>Interests, Skills &amp; Learning Goals</CardTitle>
            <CardDescription>
              Edit your technical skills, career interests, and target goals.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Career Interests</Label>
              <div className="flex flex-wrap gap-1.5">
                {CAREER_INTEREST_OPTIONS.map((item) => {
                  const active = form.careerInterests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          careerInterests: active
                            ? p.careerInterests.filter((x) => x !== item)
                            : [...p.careerInterests, item],
                        }))
                      }
                      className={cn(
                        "rounded border px-2 py-1 text-xs cursor-pointer",
                        active
                          ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      )}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Existing Skills</Label>
              <div className="flex gap-2">
                <Input
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  placeholder="Add skill..."
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const val = skillInput.trim();
                    if (!val) return;
                    setForm((p) => ({
                      ...p,
                      existingSkills: [
                        ...p.existingSkills,
                        { name: val, proficiency: "Intermediate" },
                      ],
                    }));
                    setSkillInput("");
                  }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {form.existingSkills.map((sk) => (
                  <Badge key={sk.name}>
                    {sk.name}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          existingSkills: p.existingSkills.filter(
                            (x) => x.name !== sk.name
                          ),
                        }))
                      }
                      className="ml-1 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Learning Goals</Label>
              <div className="flex gap-2">
                <Input
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="Add learning goal..."
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const val = goalInput.trim();
                    if (!val) return;
                    setForm((p) => ({
                      ...p,
                      learningGoals: [...p.learningGoals, val],
                    }));
                    setGoalInput("");
                  }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {form.learningGoals.map((g) => (
                  <Badge key={g} variant="brand">
                    {g}
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          learningGoals: p.learningGoals.filter((x) => x !== g),
                        }))
                      }
                      className="ml-1 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Opportunity, Notification & Sidebar Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Opportunities, Notifications &amp; Workspace</CardTitle>
            <CardDescription>
              Configure discovery categories, quiet hours, and sidebar layout.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Preferred Opportunity Types</Label>
              <div className="flex flex-wrap gap-1.5">
                {OPPORTUNITY_PREFERENCE_OPTIONS.map((opt) => {
                  const active = form.preferredOpportunities.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          preferredOpportunities: active
                            ? p.preferredOpportunities.filter((x) => x !== opt)
                            : [...p.preferredOpportunities, opt],
                        }))
                      }
                      className={cn(
                        "rounded border px-2 py-1 text-xs cursor-pointer",
                        active
                          ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      )}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
              <label className="flex items-center justify-between">
                <span>Email notifications preference</span>
                <Switch
                  checked={form.emailEnabled}
                  onCheckedChange={(v) => setForm({ ...form, emailEnabled: v })}
                />
              </label>
              <label className="flex items-center justify-between">
                <span>In-app notifications preference</span>
                <Switch
                  checked={form.inAppEnabled}
                  onCheckedChange={(v) => setForm({ ...form, inAppEnabled: v })}
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Web push preference (requires VAPID keys / Phase 13)</span>
                <Switch
                  checked={form.webPushEnabled}
                  onCheckedChange={(v) =>
                    setForm({ ...form, webPushEnabled: v })
                  }
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Collapse sidebar by default</span>
                <Switch
                  checked={sidebarCollapsed}
                  onCheckedChange={setSidebarCollapsed}
                />
              </label>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
      <AiSettingsPanel />
      <ApiControlCenter />
    </div>
  );
}
