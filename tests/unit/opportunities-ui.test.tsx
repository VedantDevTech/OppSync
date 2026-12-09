import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { ImportantOpportunitiesClient } from "@/components/important/ImportantOpportunitiesClient";
import { OpportunityTrackerClient } from "@/components/opportunities/OpportunityTrackerClient";
import { DEFAULT_DASHBOARD_WIDGET_ORDER } from "@/lib/constants/opportunities";
import type { DashboardBundle } from "@/services/dashboard.service";
import type {
  DashboardPreferencesRecord,
  OpportunityCategory,
  OpportunityRecord,
} from "@/types/opportunities";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

const MOCK_CATEGORY: OpportunityCategory = {
  id: "cat-1",
  user_id: "user-1",
  parent_category_id: null,
  slug: "internships",
  name: "Internships",
  icon: "Briefcase",
  color: "#4F46E5",
  sort_order: 1,
  is_system: true,
  is_archived: false,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

const MOCK_OPP: OpportunityRecord = {
  id: "opp-1",
  user_id: "user-1",
  created_by_user_id: "user-1",
  is_global: false,
  category_id: "cat-1",
  subcategory: null,
  title: "Platform Engineering Intern",
  organization: "CloudScale",
  organization_logo_url: null,
  short_description: "Work on backend services.",
  detailed_description: null,
  official_website_url: "https://cloudscale.example.com",
  application_url: "https://cloudscale.example.com/apply",
  source_url: "https://cloudscale.example.com/apply",
  discovery_source: "Manual Entry",
  discovery_method: "manual",
  enrichment_status: "complete",
  education_requirements: null,
  degree_requirements: null,
  academic_year_requirements: null,
  graduation_year_min: null,
  graduation_year_max: null,
  academic_score_requirements: null,
  required_skills: ["TypeScript"],
  preferred_skills: [],
  experience_requirements: null,
  location_restrictions: null,
  work_authorization_requirements: null,
  additional_eligibility: null,
  eligibility_status: "unknown",
  announcement_date: null,
  registration_open_date: null,
  deadline_date: "2026-12-20",
  deadline_at: null,
  deadline_precision: "date",
  event_start_date: null,
  event_end_date: null,
  assessment_date: null,
  interview_date: null,
  result_date: null,
  timezone: "UTC",
  stipend_text: null,
  salary_text: null,
  prize_text: null,
  registration_fee_text: null,
  is_free: true,
  currency: null,
  duration_text: null,
  participation_mode: "online",
  team_size_text: null,
  location_text: "Remote",
  travel_requirements: null,
  priority: "critical",
  application_status: "preparing",
  is_archived: false,
  archived_at: null,
  deleted_at: null,
  custom_fields: {},
  verification_status: "user_provided",
  registration_status: "open",
  verification_notes: null,
  last_verified_at: null,
  ai_summary: null,
  relevance_score: null,
  matching_skills: [],
  missing_skills: [],
  extraction_confidence: null,
  ai_recommendations: null,
  discovery_agent_id: null,
  source_config_id: null,
  last_source_scan_at: null,
  source_change_history: [],
  normalized_application_url: "cloudscale.example.com/apply",
  normalized_source_url: "cloudscale.example.com/apply",
  dedupe_fingerprint: "cloudscale::platform engineering intern",
  external_listing_id: null,
  edition: null,
  created_at: "2026-12-05T00:00:00Z",
  updated_at: "2026-12-05T00:00:00Z",
  category: MOCK_CATEGORY,
  bookmark: {
    id: "bm-1",
    user_id: "user-1",
    opportunity_id: "opp-1",
    is_pinned: true,
    pin_order: 1,
    importance_reason: "Dream company",
    created_at: "2026-12-05T00:00:00Z",
    updated_at: "2026-12-05T00:00:00Z",
  },
  tags: [],
};

const MOCK_PREFS: DashboardPreferencesRecord = {
  user_id: "user-1",
  layout_density: "comfortable",
  widget_order: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
  hidden_widgets: [],
  opportunity_table_prefs: { pageSize: 20, hiddenColumns: [] },
  important_view_pref: "card",
  saved_filter_presets: [],
  updated_at: "2026-12-05T00:00:00Z",
};

describe("Phase 3 Client Workspaces", () => {
  it("renders DashboardClient with real metrics and customization dialog", () => {
    const bundle: DashboardBundle = {
      preferences: MOCK_PREFS,
      metrics: {
        totalSaved: 1,
        activeOpportunities: 1,
        importantOpportunities: 1,
        upcomingDeadlines: 1,
        applicationsSubmitted: 0,
        shortlistedApplications: 0,
        selectedApplications: 0,
        closingSoon: 0,
      },
      upcomingDeadlines: [MOCK_OPP],
      importantOpportunities: [MOCK_OPP],
      categoryOverview: [
        { categoryId: "cat-1", name: "Internships", color: "#4F46E5", count: 1 },
      ],
      pipelineCounts: [{ status: "preparing", label: "Preparing", count: 1 }],
      recentActivity: [],
      recentOpportunities: [MOCK_OPP],
      categories: [MOCK_CATEGORY],
    };

    render(
      <DashboardClient
        initialBundle={bundle}
        userName="Aarav"
        userEmail="aarav@example.com"
        userTimezone="UTC"
        tags={[]}
        customFields={[]}
      />
    );

    expect(screen.getByText(/Welcome back, Aarav/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Platform Engineering Intern/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Customize/i }));
    expect(screen.getByText(/Customize Dashboard Layout/i)).toBeInTheDocument();
  });

  it("renders ImportantOpportunitiesClient with pinned section and grouping", () => {
    render(
      <ImportantOpportunitiesClient
        initialItems={[MOCK_OPP]}
        initialView="card"
        categories={[MOCK_CATEGORY]}
        tags={[]}
        customFields={[]}
        userTimezone="UTC"
      />
    );

    expect(
      screen.getByRole("heading", { name: /Pinned Opportunities/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Platform Engineering Intern/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Priority" }));
    expect(screen.getByRole("heading", { name: /Critical Priority/i })).toBeInTheDocument();
  });

  it("renders OpportunityTrackerClient and switches between Table, Kanban, and Timeline", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue({
        ok: true,
        json: async () => ({ data: { items: [MOCK_OPP], total: 1 } }),
      } as Response);

    render(
      <OpportunityTrackerClient
        initialItems={[MOCK_OPP]}
        initialTotal={1}
        categories={[MOCK_CATEGORY]}
        tags={[]}
        customFields={[]}
        preferences={MOCK_PREFS}
        userTimezone="UTC"
      />
    );

    expect(
      screen.getByRole("heading", { name: /Opportunity Tracker/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Platform Engineering Intern/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /Kanban/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/Preparing/i).length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /Timeline/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/This Month/i).length).toBeGreaterThan(0);
    });

    fetchSpy.mockRestore();
  });
});
