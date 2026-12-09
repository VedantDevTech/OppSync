import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SUGGESTED_WATCHLIST_COMPANIES } from "@/lib/constants/internships";
import { AddCareerSourceModal } from "@/components/internships/AddCareerSourceModal";
import {
  InternshipTrackerClient,
  type InternshipBundle,
} from "@/components/internships/InternshipTrackerClient";

const pushMock = vi.fn();
const replaceMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: vi.fn() }),
  usePathname: () => "/internships",
}));

const sampleBundle: InternshipBundle = {
  metrics: {
    newlyDiscovered: 1,
    verifiedOpen: 1,
    eligible: 1,
    potentiallyEligible: 0,
    needsReview: 1,
    closingSoon: 0,
    activeSources: 1,
    applicationsSubmitted: 1,
    upcomingAssessments: 0,
    upcomingInterviews: 0,
  },
  results: [
    {
      id: "res-1",
      user_id: "u1",
      domain_type: "internship",
      source_id: "src-1",
      agent_id: null,
      saved_opportunity_id: null,
      external_listing_id: "gh-101",
      requisition_id: null,
      canonical_url: "https://boards.greenhouse.io/stripe/jobs/101",
      application_url: "https://boards.greenhouse.io/stripe/jobs/101",
      title: "Software Engineering Intern",
      company_name: "Stripe",
      role_category: "Software Engineering",
      employment_type: "Internship",
      short_summary: "Build reliable payments infrastructure APIs.",
      detailed_brief: null,
      location_text: "Bengaluru",
      country: "India",
      city: "Bengaluru",
      work_mode: "hybrid",
      work_type: "full_time",
      duration_text: "12 weeks",
      stipend_text: "Paid",
      stipend_min_numeric: 80000,
      currency: "INR",
      is_paid: true,
      posting_date: "2026-12-01",
      opening_date: null,
      deadline_date: "2027-02-01",
      deadline_at: null,
      deadline_precision: "date",
      verification_status: "officially_verified",
      registration_status: "open",
      publication_gate: "verified_open",
      eligibility_status: "eligible",
      eligibility_reasons: [],
      skill_match: {
        matchingRequired: ["TypeScript", "SQL"],
        matchingPreferred: [],
        missingRequired: [],
        missingPreferred: [],
        unconfirmedSkills: [],
        relevanceScore: 92,
        calculationExplanation: "Matches TypeScript and SQL.",
      },
      relevance_score: 92,
      relevance_explanation: "Required skills 2/2 (+35) · Target company (+10)",
      extracted_details: {},
      verification_evidence: [],
      change_classification: "newly_discovered",
      is_dismissed: false,
      is_viewed: false,
      last_verified_at: "2026-12-06T08:00:00Z",
      discovered_at: "2026-12-06T08:00:00Z",
    },
    {
      id: "res-2",
      user_id: "u1",
      domain_type: "internship",
      source_id: null,
      agent_id: "ag-1",
      saved_opportunity_id: null,
      external_listing_id: null,
      requisition_id: null,
      canonical_url: "https://aggregator.example.com/role-2",
      application_url: null,
      title: "Unverified Cloud Intern",
      company_name: "CloudCo",
      role_category: "Cloud Computing",
      employment_type: "Internship",
      short_summary: "Aggregator link queued for verification.",
      detailed_brief: null,
      location_text: "Remote",
      country: null,
      city: null,
      work_mode: "online",
      work_type: "full_time",
      duration_text: null,
      stipend_text: null,
      stipend_min_numeric: null,
      currency: null,
      is_paid: null,
      posting_date: null,
      opening_date: null,
      deadline_date: null,
      deadline_at: null,
      deadline_precision: "unknown",
      verification_status: "partially_verified",
      registration_status: "open",
      publication_gate: "review_queue",
      eligibility_status: "potentially_eligible",
      eligibility_reasons: [],
      skill_match: {
        matchingRequired: [],
        matchingPreferred: [],
        missingRequired: ["Kubernetes"],
        missingPreferred: [],
        unconfirmedSkills: [],
        relevanceScore: 48,
        calculationExplanation: "Missing Kubernetes.",
      },
      relevance_score: 48,
      relevance_explanation: "Location/remote match (+15)",
      extracted_details: {},
      verification_evidence: [],
      change_classification: "requires_review",
      is_dismissed: false,
      is_viewed: false,
      last_verified_at: null,
      discovered_at: "2026-12-06T08:00:00Z",
    },
  ],
  sources: [
    {
      id: "src-1",
      user_id: "u1",
      domain_type: "internship",
      organization_name: "Stripe",
      original_url: "https://boards.greenhouse.io/stripe",
      canonical_url: "https://boards.greenhouse.io/stripe",
      official_domain: "greenhouse.io",
      source_type: "ats_board",
      retrieval_method: "public_ats_api",
      adapter_name: "greenhouse_public_api",
      relevant_listing_urls: [],
      supported_categories: ["Software Engineering"],
      role_keywords: ["intern"],
      excluded_keywords: ["senior"],
      preferred_locations: ["Bengaluru"],
      experience_filters: ["student"],
      graduation_years: [2027],
      custom_instructions: null,
      scan_frequency: "daily",
      custom_interval_hours: null,
      preferred_scan_time: "08:00",
      timezone: "UTC",
      verification_policy: "official_required",
      pagination_limit: 25,
      request_budget_daily: 12,
      status: "healthy",
      last_successful_scan_at: "2026-12-06T08:00:00Z",
      last_attempted_scan_at: "2026-12-06T08:00:00Z",
      next_scheduled_scan_at: "2026-12-07T08:00:00Z",
      total_discoveries: 4,
      new_discoveries: 1,
      last_error: null,
      consecutive_failures: 0,
      active_version: 1,
      created_at: "2026-12-05T08:00:00Z",
      updated_at: "2026-12-06T08:00:00Z",
    },
  ],
  agents: [
    {
      id: "ag-1",
      user_id: "u1",
      domain_type: "internship",
      name: "Backend Summer Agent",
      natural_language_prompt: "Find backend internships in Bengaluru",
      categories: ["Software Engineering"],
      search_keywords: ["backend intern"],
      target_roles: ["Backend Development"],
      target_companies: ["Stripe"],
      preferred_locations: ["Bengaluru"],
      excluded_keywords: ["senior"],
      eligibility_filters: {},
      frequency: "daily",
      preferred_time: "08:00",
      timezone: "UTC",
      max_results: 10,
      daily_ai_budget: 20,
      notify_on_new: true,
      status: "active",
      last_run_at: null,
      next_run_at: null,
      created_at: "2026-12-06T08:00:00Z",
    },
  ],
  watchlist: [
    {
      id: "wl-1",
      user_id: "u1",
      organization_name: "Stripe",
      group_name: "Major Technology Companies",
      official_website: "https://stripe.com",
      career_website: "https://stripe.com/jobs/university",
      preferred_roles: ["Software Engineering"],
      preferred_locations: ["Bengaluru"],
      priority: "high",
      monitoring_enabled: true,
      notifications_enabled: true,
      notes: null,
      last_scan_at: null,
      new_discoveries: 1,
    },
  ],
  searchPreferences: {
    user_id: "u1",
    preferred_roles: ["Software Engineering"],
    preferred_locations: ["Bengaluru"],
    preferred_cities: [],
    preferred_countries: [],
    allow_remote: true,
    allow_hybrid: true,
    allow_onsite: true,
    willing_to_relocate: false,
    work_authorization: null,
    paid_only: false,
    min_stipend_numeric: null,
    preferred_duration: null,
    availability_start: null,
    availability_end: null,
    full_time_available: true,
    part_time_available: false,
    notify_mode: "daily_digest",
    notify_eligible_only: true,
    min_relevance_threshold: 40,
  },
  internshipApplications: [],
  referrals: [],
  scanRuns: [
    {
      id: "run-1",
      source_id: "src-1",
      status: "completed",
      is_baseline: true,
      is_test_scan: false,
      candidates_found: 4,
      new_count: 1,
      updated_count: 0,
      verified_count: 1,
      review_count: 0,
      error_detail: null,
      started_at: "2026-12-06T08:00:00Z",
      completed_at: "2026-12-06T08:00:02Z",
    },
  ],
  latestReport: {
    id: "rep-1",
    report_date: "2026-12-06",
    sources_scanned: 1,
    sources_succeeded: 1,
    sources_failed: 0,
    new_count: 1,
    verified_open_count: 1,
    eligible_count: 1,
    deadline_changes_count: 0,
    report_payload: {
      summary: "1 verified open internship matched today.",
      recommendations: ["Prioritize Software Engineering Intern at Stripe."],
    },
    generated_at: "2026-12-06T08:05:00Z",
  },
  suggestedCompanies: SUGGESTED_WATCHLIST_COMPANIES,
};

describe("Phase 6 Internship Tracker UI", () => {
  it("renders Internship Tracker Overview, KPI metrics, feed items, and scheduler notice", () => {
    render(<InternshipTrackerClient initialBundle={sampleBundle} initialSection="overview" />);
    expect(screen.getByText("Internship Tracker")).toBeInTheDocument();
    expect(screen.getByText(/Automatic monitoring requires an active cloud scheduler/i)).toBeInTheDocument();
    expect(screen.getByText("Software Engineering Intern")).toBeInTheDocument();
    expect(screen.getByText("Unverified Cloud Intern")).toBeInTheDocument();
    expect(screen.getByText(/1 verified open internship matched today/i)).toBeInTheDocument();
  });

  it("switches to My Career Sources and AI Internship Discovery separating verified vs review queue", () => {
    render(<InternshipTrackerClient initialBundle={sampleBundle} initialSection="overview" />);

    fireEvent.click(screen.getByRole("button", { name: "My Career Sources" }));
    expect(screen.getByText("Dynamic Career Source Manager")).toBeInTheDocument();
    expect(screen.getByText("greenhouse_public_api")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "AI Internship Discovery" }));
    expect(screen.getByText(/Verified Open Feed \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Verification & Review Queue \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Backend Summer Agent")).toBeInTheDocument();
  });

  it("renders Target Companies and Social Media Discovery honest Phase 9 boundary", () => {
    render(<InternshipTrackerClient initialBundle={sampleBundle} initialSection="target-companies" />);
    expect(screen.getByText(/Your Followed Organizations \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText("Google")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Social Media Discovery" }));
    expect(screen.getByText(/YouTube & Public Social Media Discovery \(Phase 9 Active\)/i)).toBeInTheDocument();
  });

  it("renders AddCareerSourceModal in single and bulk URL mode", () => {
    render(
      <AddCareerSourceModal
        open={true}
        onOpenChange={vi.fn()}
        onCreated={vi.fn()}
      />
    );
    expect(screen.getByText("Add Dynamic Career Source")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bulk URLs (up to 15)" }));
    expect(screen.getByLabelText("One Career Portal URL Per Line")).toBeInTheDocument();
  });
});
