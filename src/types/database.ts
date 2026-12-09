export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  country: string | null;
  city: string | null;
  timezone: string;
  onboarding_completed: boolean;
  onboarding_step: number;
  created_at: string;
  updated_at: string;
}

export interface CareerProfile {
  id: string;
  user_id: string;
  education_level: string | null;
  degree: string | null;
  institution: string | null;
  academic_year: string | null;
  graduation_year: number | null;
  academic_score: string | null;
  professional_status: string | null;
  career_interests: string[];
  existing_skills: Array<{ name: string; proficiency?: string }>;
  preferred_opportunities: string[];
  learning_goals: string[];
  updated_at: string;
}

export interface UserPreferences {
  user_id: string;
  theme: "light";
  sidebar_collapsed: boolean;
  preferred_city: string | null;
  preferred_states: string[];
  remote_opportunities: boolean;
  national_opportunities: boolean;
  international_online: boolean;
  travel_preference: string | null;
  updated_at: string;
}

export interface NotificationPreferences {
  user_id: string;
  email_enabled: boolean;
  in_app_enabled: boolean;
  web_push_enabled: boolean;
  daily_briefing_time: string;
  preferred_timezone: string;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  updated_at: string;
}

export interface WorkspaceUserBundle {
  profile: UserProfile | null;
  careerProfile: CareerProfile | null;
  userPreferences: UserPreferences | null;
  notificationPreferences: NotificationPreferences | null;
}
