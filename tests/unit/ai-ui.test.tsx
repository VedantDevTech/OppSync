import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AIIntelligenceClient } from "@/components/ai/AIIntelligenceClient";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import type { AiImportJobRecord } from "@/types/ai";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ai-intelligence",
}));

const sampleJob: AiImportJobRecord = {
  id: "job-1",
  user_id: "u1",
  input_type: "url",
  source_url: "https://careers.example.com/intern",
  normalized_source_url: "https://careers.example.com/intern",
  source_domain: "careers.example.com",
  raw_text_excerpt: null,
  attachment_name: null,
  attachment_mime: null,
  status: "awaiting_review",
  current_stage: "ready_for_review",
  attempts: 1,
  model_used: "gemini-3.8-flash",
  url_retrieval_status: "retrieved",
  error_code: null,
  error_message: null,
  started_at: "2026-12-05T10:00:00Z",
  completed_at: "2026-12-05T10:00:05Z",
  created_at: "2026-12-05T10:00:00Z",
  items: [
    {
      id: "item-1",
      user_id: "u1",
      job_id: "job-1",
      item_index: 0,
      title: "Backend Intern 2027",
      organization: "Acme Cloud",
      category_slug: "internships",
      extracted_payload: {
        title: "Backend Intern 2027",
        organization: "Acme Cloud",
        category: "Internship",
        subcategory: "Backend",
        shortDescription: "Summer internship at Acme Cloud focusing on APIs and SQL.",
        detailedBrief: {
          overview: "Summer internship.",
          eligibilitySummary: null,
          requiredSkillsSummary: null,
          benefitsSummary: null,
          importantDatesSummary: null,
          applicationProcessSummary: null,
          importantInstructions: [],
          recommendedNextAction: null,
        },
        detailedDescription: "Build distributed services.",
        officialWebsite: "https://acme.example.com",
        applicationUrl: "https://careers.example.com/intern",
        sourceUrls: ["https://careers.example.com/intern"],
        eligibility: {
          education: ["Undergraduate"],
          degrees: ["B.Tech"],
          graduationYears: [2028],
          academicYears: [],
          eligibleBranches: [],
          academicScoreRequirement: null,
          requiredSkills: ["SQL", "Node.js"],
          preferredSkills: [],
          experience: null,
          locationRestrictions: null,
          workAuthorization: null,
          ageRequirement: null,
          additionalRequirements: [],
        },
        importantDates: [
          {
            kind: "application_deadline",
            label: "Application Deadline",
            date: "2027-01-15",
            dateTimeIso: null,
            precision: "date",
            timezone: "UTC",
            confidence: "high",
            evidenceExcerpt: "Apply before Jan 15, 2027",
          },
        ],
        location: "Remote",
        participationMode: "online",
        stipend: null,
        salary: null,
        prize: null,
        registrationFee: null,
        isFree: true,
        currency: null,
        travelSupport: null,
        accommodationSupport: null,
        duration: null,
        teamSize: null,
        rounds: [],
        applicationInstructions: [],
        submissionRequirements: [],
        contactInfo: null,
        tags: ["SQL"],
        missingFields: ["stipend"],
        warnings: [],
        aiRecommendations: ["Review PostgreSQL indexing"],
      },
      verification_payload: {
        status: "partially_verified",
        registrationStatus: "open",
        officialDomainVerified: false,
        evidence: [
          {
            field: "applicationDeadline",
            value: "2027-01-15",
            sourceUrl: "https://careers.example.com/intern",
            sourceType: "partner",
            evidenceExcerpt: "Closes Jan 15, 2027",
            retrievedAt: "2026-12-05T10:00:05Z",
            verificationStatus: "partially_verified",
          },
        ],
        conflicts: [
          {
            field: "applicationDeadline",
            recommendedValue: "2027-01-15",
            reason: "Official portal updated date from Jan 10 to Jan 15.",
            values: [],
          },
        ],
        groundingQueries: [],
        groundingUrls: [],
        summary: "Found supporting registration page.",
        lastVerifiedAt: "2026-12-05T10:00:05Z",
      },
      eligibility_payload: {
        status: "eligible",
        reasons: [
          {
            criterion: "Graduation Year",
            requirement: "2028",
            userValue: "2028",
            outcome: "matches",
            explanation: "Matches 2028.",
          },
        ],
        summary: "Matches profile requirements.",
      },
      skill_match_payload: {
        matchingRequired: ["SQL"],
        matchingPreferred: [],
        missingRequired: ["Node.js"],
        missingPreferred: [],
        unconfirmedSkills: [],
        relevanceScore: 63,
        calculationExplanation: "1/2 required skills matched.",
      },
      schedule_suggestions: {
        calendarEvents: [
          {
            title: "Application Deadline: Backend Intern 2027",
            eventKind: "opportunity_deadline",
            datePrecision: "date",
            startDate: "2027-01-15",
            startAt: null,
            needsReview: false,
          },
        ],
        reminders: [],
        preparationTasks: [
          {
            title: "Prepare for Backend Intern 2027",
            priority: "high",
            estimatedMinutes: 60,
            checklist: ["Review SQL"],
          },
        ],
      },
      duplicate_candidates: [],
      priority_recommendation: {
        priority: "high",
        reason: "Good skill match",
        suggestedStatus: "interested",
      },
      review_status: "pending_review",
      saved_opportunity_id: null,
      created_at: "2026-12-05T10:00:05Z",
    },
  ],
};

describe("Phase 5 AI Intelligence & Smart Import UI", () => {
  it("renders AIIntelligenceClient inbox with verification conflicts, eligibility & save actions", () => {
    render(
      <AIIntelligenceClient
        initialJobs={[sampleJob]}
        initialUsage={{
          totalRequests: 2,
          successfulRequests: 2,
          failedRequests: 0,
          requestsToday: 2,
          dailyLimit: 50,
          totalTokens: 1200,
          groundedRequests: 1,
          multimodalRequests: 0,
          byFeature: [],
          byModel: [],
          recentLogs: [],
        }}
        configured={true}
        aiEnabled={true}
        models={[
          {
            id: "gemini-3.8-flash",
            tier: "balanced",
            textInput: true,
            imageInput: true,
            pdfInput: true,
            videoInput: true,
            structuredOutput: true,
            googleSearch: true,
            urlContext: true,
            functionCalling: true,
          },
        ]}
        categories={[]}
      />
    );

    expect(
      screen.getByText(/AI Intelligence & Smart Import Inbox/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText("Conflicting Source Information Detected")
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("Backend Intern 2027")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save & Schedule/i })
    ).toBeInTheDocument();
  });

  it("renders SmartImportModal tabs cleanly for URL, Batch, Text, Image & PDF", () => {
    render(<SmartImportModal open={true} onOpenChange={() => undefined} />);

    expect(screen.getByText("Single URL")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Paste Text/i }));
    expect(
      screen.getByLabelText(/Paste Email, Telegram \/ WhatsApp/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /PDF Rulebook/i }));
    expect(
      screen.getByText(/Upload Official Brochure, Rulebook, or Opportunity PDF/i)
    ).toBeInTheDocument();
  });
});
