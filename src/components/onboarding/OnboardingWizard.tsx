"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Plus,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  CAREER_INTEREST_OPTIONS,
  LEARNING_GOAL_SUGGESTIONS,
  OPPORTUNITY_PREFERENCE_OPTIONS,
  type OnboardingInput,
} from "@/lib/validation/onboarding";
import type { WorkspaceUserBundle } from "@/types/database";
import { getBrowserTimezone, resolveOnboardingTimezone } from "@/lib/timezone";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: 1, title: "Personal Profile" },
  { id: 2, title: "Education & Career" },
  { id: 3, title: "Career Interests" },
  { id: 4, title: "Existing Skills" },
  { id: 5, title: "Opportunity Preferences" },
  { id: 6, title: "Location Preferences" },
  { id: 7, title: "Learning Goals" },
  { id: 8, title: "Notification Preferences" },
  { id: 9, title: "Welcome to OppSync" },
] as const;

interface OnboardingWizardProps {
  initialBundle: WorkspaceUserBundle;
  userEmail: string;
}

export function OnboardingWizard({
  initialBundle,
  userEmail,
}: OnboardingWizardProps) {
  const router = useRouter();
  const timezoneTouchedRef = React.useRef(false);
  const preferredTimezoneTouchedRef = React.useRef(false);
  const onboardingAlreadyCompleted = Boolean(
    initialBundle.profile?.onboarding_completed
  );

  const [step, setStep] = React.useState<number>(
    Math.min(Math.max(initialBundle.profile?.onboarding_step ?? 1, 1), 9)
  );
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [customInterest, setCustomInterest] = React.useState("");
  const [skillName, setSkillName] = React.useState("");
  const [skillLevel, setSkillLevel] = React.useState<
    "Beginner" | "Intermediate" | "Advanced" | "Expert"
  >("Intermediate");
  const [customState, setCustomState] = React.useState("");
  const [customGoal, setCustomGoal] = React.useState("");

  const [form, setForm] = React.useState<OnboardingInput>({
    fullName: initialBundle.profile?.full_name ?? "",
    avatarUrl: initialBundle.profile?.avatar_url ?? "",
    country: initialBundle.profile?.country ?? "",
    city: initialBundle.profile?.city ?? "",
    timezone: initialBundle.profile?.timezone ?? "UTC",

    educationLevel: initialBundle.careerProfile?.education_level ?? "",
    degree: initialBundle.careerProfile?.degree ?? "",
    institution: initialBundle.careerProfile?.institution ?? "",
    academicYear: initialBundle.careerProfile?.academic_year ?? "",
    graduationYear: initialBundle.careerProfile?.graduation_year ?? null,
    academicScore: initialBundle.careerProfile?.academic_score ?? "",
    professionalStatus: initialBundle.careerProfile?.professional_status ?? "",

    careerInterests: initialBundle.careerProfile?.career_interests ?? [],
    existingSkills: (initialBundle.careerProfile?.existing_skills ?? []).map((s) => ({
      name: s.name,
      proficiency:
        s.proficiency === "Beginner" ||
        s.proficiency === "Intermediate" ||
        s.proficiency === "Advanced" ||
        s.proficiency === "Expert"
          ? s.proficiency
          : undefined,
    })),
    preferredOpportunities:
      initialBundle.careerProfile?.preferred_opportunities ?? [],
    learningGoals: initialBundle.careerProfile?.learning_goals ?? [],

    preferredCity: initialBundle.userPreferences?.preferred_city ?? "",
    preferredStates: initialBundle.userPreferences?.preferred_states ?? [],
    remoteOpportunities:
      initialBundle.userPreferences?.remote_opportunities ?? true,
    nationalOpportunities:
      initialBundle.userPreferences?.national_opportunities ?? true,
    internationalOnline:
      initialBundle.userPreferences?.international_online ?? true,
    travelPreference:
      initialBundle.userPreferences?.travel_preference ?? "City & nearby",

    emailEnabled: initialBundle.notificationPreferences?.email_enabled ?? true,
    inAppEnabled: initialBundle.notificationPreferences?.in_app_enabled ?? true,
    webPushEnabled:
      initialBundle.notificationPreferences?.web_push_enabled ?? false,
    dailyBriefingTime:
      initialBundle.notificationPreferences?.daily_briefing_time ?? "08:30",
    preferredTimezone:
      initialBundle.notificationPreferences?.preferred_timezone ??
      initialBundle.profile?.timezone ??
      "UTC",
    quietHoursStart:
      initialBundle.notificationPreferences?.quiet_hours_start ?? "23:00",
    quietHoursEnd:
      initialBundle.notificationPreferences?.quiet_hours_end ?? "07:00",

    onboardingStep: initialBundle.profile?.onboarding_step ?? 1,
    onboardingCompleted: initialBundle.profile?.onboarding_completed ?? false,
  });

  React.useEffect(() => {
    const browserTz = getBrowserTimezone();
    if (!browserTz || onboardingAlreadyCompleted) return;
    setForm((prev) => {
      const nextTz = resolveOnboardingTimezone({
        savedTimezone: prev.timezone,
        onboardingCompleted: onboardingAlreadyCompleted,
        browserTimezone: browserTz,
        manuallyEdited: timezoneTouchedRef.current,
      });
      const nextPreferredTz = resolveOnboardingTimezone({
        savedTimezone: prev.preferredTimezone,
        onboardingCompleted: onboardingAlreadyCompleted,
        browserTimezone: nextTz !== "UTC" ? nextTz : browserTz,
        manuallyEdited: preferredTimezoneTouchedRef.current,
      });
      if (nextTz === prev.timezone && nextPreferredTz === prev.preferredTimezone) {
        return prev;
      }
      return {
        ...prev,
        timezone: nextTz,
        preferredTimezone: nextPreferredTz,
      };
    });
  }, [onboardingAlreadyCompleted]);

  const persistProgress = async (nextStep: number, completed = false) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: OnboardingInput = {
        ...form,
        onboardingStep: nextStep,
        onboardingCompleted: completed,
      };
      const res = await fetch("/api/v1/onboarding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(json?.error || "Could not save onboarding progress.");
      }
      if (completed) {
        router.push("/dashboard");
        router.refresh();
      } else {
        setStep(nextStep);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save onboarding step."
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleArrayValue = (
    key: "careerInterests" | "preferredOpportunities" | "learningGoals",
    value: string
  ) => {
    setForm((prev) => {
      const current = prev[key];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  };

  const addSkill = () => {
    const trimmed = skillName.trim();
    if (!trimmed) return;
    if (
      form.existingSkills.some(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setSkillName("");
      return;
    }
    setForm((prev) => ({
      ...prev,
      existingSkills: [
        ...prev.existingSkills,
        { name: trimmed, proficiency: skillLevel },
      ],
    }));
    setSkillName("");
  };

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <OppSyncLogo size="md" />
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span>Signed in as {userEmail}</span>
            <Badge variant="brand">
              Step {step} of {STEPS.length}
            </Badge>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.06)] sm:p-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#4F46E5]">
                Workspace Personalization
              </p>
              <h1 className="mt-1 text-xl font-semibold text-[#0F172A]">
                {STEPS[step - 1]?.title}
              </h1>
            </div>
            <span className="font-mono text-xs font-medium text-[#64748B]">
              {progressPct}%
            </span>
          </div>

          <Progress value={progressPct} className="mt-3 h-1.5" />

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
            >
              {errorMsg}
            </div>
          )}

          <div className="mt-6 space-y-5">
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-name">Full name</Label>
                  <Input
                    id="ob-name"
                    value={form.fullName}
                    onChange={(e) =>
                      setForm({ ...form, fullName: e.target.value })
                    }
                    placeholder="e.g., Aarav Kulkarni"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-avatar">Profile image URL (optional)</Label>
                  <Input
                    id="ob-avatar"
                    value={form.avatarUrl}
                    onChange={(e) =>
                      setForm({ ...form, avatarUrl: e.target.value })
                    }
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-country">Country</Label>
                  <Input
                    id="ob-country"
                    value={form.country}
                    onChange={(e) =>
                      setForm({ ...form, country: e.target.value })
                    }
                    placeholder="e.g., India"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-city">City</Label>
                  <Input
                    id="ob-city"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g., Pune"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-tz">Timezone</Label>
                  <Input
                    id="ob-tz"
                    value={form.timezone}
                    onChange={(e) => {
                      timezoneTouchedRef.current = true;
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        timezone: val,
                        preferredTimezone: preferredTimezoneTouchedRef.current
                          ? prev.preferredTimezone
                          : val,
                      }));
                    }}
                    placeholder="Asia/Kolkata"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ob-edu">Current education level</Label>
                  <Input
                    id="ob-edu"
                    value={form.educationLevel}
                    onChange={(e) =>
                      setForm({ ...form, educationLevel: e.target.value })
                    }
                    placeholder="Undergraduate / Postgraduate / Working"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-degree">Degree / Major</Label>
                  <Input
                    id="ob-degree"
                    value={form.degree}
                    onChange={(e) => setForm({ ...form, degree: e.target.value })}
                    placeholder="B.Tech Computer Science"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-inst">Institution / Organization</Label>
                  <Input
                    id="ob-inst"
                    value={form.institution}
                    onChange={(e) =>
                      setForm({ ...form, institution: e.target.value })
                    }
                    placeholder="University or Company name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-ay">Academic year</Label>
                  <Input
                    id="ob-ay"
                    value={form.academicYear}
                    onChange={(e) =>
                      setForm({ ...form, academicYear: e.target.value })
                    }
                    placeholder="e.g., 3rd Year"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-gy">Graduation year</Label>
                  <Input
                    id="ob-gy"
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
                    placeholder="2027"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-score">Academic score (optional)</Label>
                  <Input
                    id="ob-score"
                    value={form.academicScore}
                    onChange={(e) =>
                      setForm({ ...form, academicScore: e.target.value })
                    }
                    placeholder="e.g., 8.9 CGPA"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-status">Current professional status</Label>
                  <Input
                    id="ob-status"
                    value={form.professionalStatus}
                    onChange={(e) =>
                      setForm({ ...form, professionalStatus: e.target.value })
                    }
                    placeholder="Student / Seeking Internship / Full-time"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <p className="text-xs text-[#64748B]">
                  Select all domains you want OppSync to personalize around.
                </p>
                <div className="flex flex-wrap gap-2">
                  {CAREER_INTEREST_OPTIONS.map((interest) => {
                    const active = form.careerInterests.includes(interest);
                    return (
                      <button
                        key={interest}
                        type="button"
                        onClick={() =>
                          toggleArrayValue("careerInterests", interest)
                        }
                        className={cn(
                          "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1]"
                        )}
                      >
                        {interest}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={customInterest}
                    onChange={(e) => setCustomInterest(e.target.value)}
                    placeholder="Add custom career interest..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const val = customInterest.trim();
                      if (!val) return;
                      if (!form.careerInterests.includes(val)) {
                        setForm((p) => ({
                          ...p,
                          careerInterests: [...p.careerInterests, val],
                        }));
                      }
                      setCustomInterest("");
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
                {form.careerInterests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {form.careerInterests.map((item) => (
                      <Badge key={item} variant="brand">
                        {item}
                        <button
                          type="button"
                          aria-label={`Remove ${item}`}
                          onClick={() =>
                            toggleArrayValue("careerInterests", item)
                          }
                          className="ml-1 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <p className="text-xs text-[#64748B]">
                  Add your existing technical skills and optional self-reported
                  proficiency.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    placeholder="e.g., TypeScript, Python, SQL, React"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSkill();
                      }
                    }}
                  />
                  <select
                    aria-label="Proficiency level"
                    value={skillLevel}
                    onChange={(e) =>
                      setSkillLevel(
                        e.target.value as
                          | "Beginner"
                          | "Intermediate"
                          | "Advanced"
                          | "Expert"
                      )
                    }
                    className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>
                  <Button type="button" variant="outline" onClick={addSkill}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                {form.existingSkills.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E2E8F0] p-4 text-center text-xs text-[#64748B]">
                    No skills added yet. You can add them now or later in Career
                    Assets.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {form.existingSkills.map((skill) => (
                      <Badge key={skill.name} variant="default" className="py-1">
                        <span>{skill.name}</span>
                        {skill.proficiency && (
                          <span className="text-[10px] text-[#64748B]">
                            · {skill.proficiency}
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={`Remove ${skill.name}`}
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              existingSkills: p.existingSkills.filter(
                                (s) => s.name !== skill.name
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
                )}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3">
                <p className="text-xs text-[#64748B]">
                  Choose which opportunity categories you want prioritized across
                  your workspace.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {OPPORTUNITY_PREFERENCE_OPTIONS.map((opt) => {
                    const active = form.preferredOpportunities.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          toggleArrayValue("preferredOpportunities", opt)
                        }
                        className={cn(
                          "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium cursor-pointer",
                          active
                            ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]"
                        )}
                      >
                        <span>{opt}</span>
                        {active && <CheckCircle2 className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-pref-city">Preferred city</Label>
                    <Input
                      id="ob-pref-city"
                      value={form.preferredCity}
                      onChange={(e) =>
                        setForm({ ...form, preferredCity: e.target.value })
                      }
                      placeholder="e.g., Pune, Bengaluru"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-travel">Travel preference</Label>
                    <Input
                      id="ob-travel"
                      value={form.travelPreference}
                      onChange={(e) =>
                        setForm({ ...form, travelPreference: e.target.value })
                      }
                      placeholder="City & nearby / National with travel"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Preferred states / regions</Label>
                  <div className="flex gap-2">
                    <Input
                      value={customState}
                      onChange={(e) => setCustomState(e.target.value)}
                      placeholder="e.g., Maharashtra, Karnataka"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const val = customState.trim();
                        if (!val) return;
                        if (!form.preferredStates.includes(val)) {
                          setForm((p) => ({
                            ...p,
                            preferredStates: [...p.preferredStates, val],
                          }));
                        }
                        setCustomState("");
                      }}
                    >
                      Add
                    </Button>
                  </div>
                  {form.preferredStates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {form.preferredStates.map((st) => (
                        <Badge key={st} variant="info">
                          {st}
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                preferredStates: p.preferredStates.filter(
                                  (x) => x !== st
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
                  )}
                </div>

                <div className="space-y-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      Include Remote opportunities
                    </span>
                    <Switch
                      checked={form.remoteOpportunities}
                      onCheckedChange={(v) =>
                        setForm({ ...form, remoteOpportunities: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      Include National flagship opportunities
                    </span>
                    <Switch
                      checked={form.nationalOpportunities}
                      onCheckedChange={(v) =>
                        setForm({ ...form, nationalOpportunities: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      Include International online competitions &amp; events
                    </span>
                    <Switch
                      checked={form.internationalOnline}
                      onCheckedChange={(v) =>
                        setForm({ ...form, internationalOnline: v })
                      }
                    />
                  </label>
                </div>
              </div>
            )}

            {step === 7 && (
              <div className="space-y-4">
                <p className="text-xs text-[#64748B]">
                  Select optional learning goals to save for the Skill Tracker
                  (roadmaps will be generated in Phase 10).
                </p>
                <div className="flex flex-wrap gap-2">
                  {LEARNING_GOAL_SUGGESTIONS.map((goal) => {
                    const active = form.learningGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleArrayValue("learningGoals", goal)}
                        className={cn(
                          "rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer",
                          active
                            ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                        )}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    placeholder="Add custom learning goal..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const val = customGoal.trim();
                      if (!val) return;
                      if (!form.learningGoals.includes(val)) {
                        setForm((p) => ({
                          ...p,
                          learningGoals: [...p.learningGoals, val],
                        }));
                      }
                      setCustomGoal("");
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>
            )}

            {step === 8 && (
              <div className="space-y-4">
                <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                  These preferences are saved to your profile now. In-app
                  notifications and persistent reminder queues are active;
                  external Email (SMTP), Web Push (VAPID), and Telegram delivery
                  channels require provider credentials (or Phase 13 cloud setup).
                </div>

                <div className="space-y-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      Email notifications preference
                    </span>
                    <Switch
                      checked={form.emailEnabled}
                      onCheckedChange={(v) =>
                        setForm({ ...form, emailEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      In-app notification center preference
                    </span>
                    <Switch
                      checked={form.inAppEnabled}
                      onCheckedChange={(v) =>
                        setForm({ ...form, inAppEnabled: v })
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="font-medium text-[#0F172A]">
                      Web push notifications preference
                    </span>
                    <Switch
                      checked={form.webPushEnabled}
                      onCheckedChange={(v) =>
                        setForm({ ...form, webPushEnabled: v })
                      }
                    />
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-brief">Daily briefing time</Label>
                    <Input
                      id="ob-brief"
                      type="time"
                      value={form.dailyBriefingTime}
                      onChange={(e) =>
                        setForm({ ...form, dailyBriefingTime: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-ntz">Preferred timezone</Label>
                    <Input
                      id="ob-ntz"
                      value={form.preferredTimezone}
                      onChange={(e) => {
                        preferredTimezoneTouchedRef.current = true;
                        setForm({ ...form, preferredTimezone: e.target.value });
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-qs">Quiet hours start</Label>
                    <Input
                      id="ob-qs"
                      type="time"
                      value={form.quietHoursStart}
                      onChange={(e) =>
                        setForm({ ...form, quietHoursStart: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-qe">Quiet hours end</Label>
                    <Input
                      id="ob-qe"
                      type="time"
                      value={form.quietHoursEnd}
                      onChange={(e) =>
                        setForm({ ...form, quietHoursEnd: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 9 && (
              <div className="space-y-4">
                <div className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                    <Sparkles className="h-4 w-4 text-[#4F46E5]" />
                    Your OppSync workspace is personalized and ready
                  </div>
                  <p className="mt-1 text-xs text-[#475569]">
                    You can update any of these preferences anytime from Settings
                    or My Profile.
                  </p>
                </div>

                <dl className="grid gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Name &amp; Location</dt>
                    <dd className="mt-0.5 font-medium text-[#0F172A]">
                      {form.fullName || "Not specified"} ·{" "}
                      {[form.city, form.country].filter(Boolean).join(", ") ||
                        "Location optional"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Education</dt>
                    <dd className="mt-0.5 font-medium text-[#0F172A]">
                      {[form.degree, form.institution]
                        .filter(Boolean)
                        .join(" · ") || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Interests &amp; Skills</dt>
                    <dd className="mt-0.5 font-medium text-[#0F172A]">
                      {form.careerInterests.length} interests ·{" "}
                      {form.existingSkills.length} skills
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Learning Goals</dt>
                    <dd className="mt-0.5 font-medium text-[#0F172A]">
                      {form.learningGoals.length > 0
                        ? form.learningGoals.join(", ")
                        : "None selected yet"}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
            <div>
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  disabled={saving}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step < 9 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => persistProgress(step + 1, false)}
                  disabled={saving}
                >
                  <SkipForward className="h-4 w-4" />
                  Skip step
                </Button>
              )}

              {step < 9 ? (
                <Button
                  type="button"
                  onClick={() => persistProgress(step + 1, false)}
                  disabled={saving}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save &amp; Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => persistProgress(9, true)}
                  disabled={saving}
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Enter OppSync Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
