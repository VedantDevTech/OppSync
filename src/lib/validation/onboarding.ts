import { z } from "zod";

export const skillItemSchema = z.object({
  name: z.string().trim().min(1).max(60),
  proficiency: z
    .enum(["Beginner", "Intermediate", "Advanced", "Expert"])
    .optional(),
});

export const onboardingSchema = z.object({
  // Step 1: Personal Profile
  fullName: z.string().trim().max(100).optional().default(""),
  avatarUrl: z.string().trim().max(500).optional().default(""),
  country: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  timezone: z.string().trim().max(80).default("UTC"),

  // Step 2: Education & Career
  educationLevel: z.string().trim().max(80).optional().default(""),
  degree: z.string().trim().max(120).optional().default(""),
  institution: z.string().trim().max(140).optional().default(""),
  academicYear: z.string().trim().max(60).optional().default(""),
  graduationYear: z.union([z.number().int().min(1980).max(2040), z.null()]).optional().default(null),
  academicScore: z.string().trim().max(40).optional().default(""),
  professionalStatus: z.string().trim().max(80).optional().default(""),

  // Step 3: Career Interests
  careerInterests: z.array(z.string().trim().max(80)).default([]),

  // Step 4: Existing Skills
  existingSkills: z.array(skillItemSchema).default([]),

  // Step 5: Opportunity Preferences
  preferredOpportunities: z.array(z.string().trim().max(60)).default([]),

  // Step 6: Location Preferences
  preferredCity: z.string().trim().max(80).optional().default(""),
  preferredStates: z.array(z.string().trim().max(80)).default([]),
  remoteOpportunities: z.boolean().default(true),
  nationalOpportunities: z.boolean().default(true),
  internationalOnline: z.boolean().default(true),
  travelPreference: z.string().trim().max(80).optional().default("City & nearby"),

  // Step 7: Learning Goals
  learningGoals: z.array(z.string().trim().max(80)).default([]),

  // Step 8: Notification Preferences
  emailEnabled: z.boolean().default(true),
  inAppEnabled: z.boolean().default(true),
  webPushEnabled: z.boolean().default(false),
  dailyBriefingTime: z.string().trim().max(10).default("08:30"),
  preferredTimezone: z.string().trim().max(80).default("UTC"),
  quietHoursStart: z.string().trim().max(10).optional().default("23:00"),
  quietHoursEnd: z.string().trim().max(10).optional().default("07:00"),

  // Meta
  onboardingStep: z.number().int().min(1).max(9).default(1),
  onboardingCompleted: z.boolean().default(false),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const CAREER_INTEREST_OPTIONS = [
  "Software Engineering",
  "Data Analytics",
  "Data Science",
  "Artificial Intelligence",
  "Machine Learning",
  "Cloud Computing",
  "DevOps",
  "Cybersecurity",
  "Web Development",
  "Research",
] as const;

export const OPPORTUNITY_PREFERENCE_OPTIONS = [
  "Internships",
  "Jobs",
  "Hackathons",
  "Competitions",
  "Events",
  "Certifications",
  "Scholarships",
  "Research opportunities",
  "Student programs",
  "Courses",
] as const;

export const LEARNING_GOAL_SUGGESTIONS = [
  "Data Analytics",
  "DSA",
  "Python",
  "SQL",
  "Cloud Computing",
  "GATE",
  "Certification preparation",
  "System Design",
  "AI & Machine Learning",
] as const;
