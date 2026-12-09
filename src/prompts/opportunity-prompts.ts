import { wrapUntrustedSource } from "@/lib/ai/security";
import type { OpportunityRecord } from "@/types/opportunities";

export function buildOpportunityExtractionPrompt(params: {
  sourceLabel: string;
  content: string;
  sourceUrl?: string | null;
  availableCategories: string[];
}): string {
  const fenced = wrapUntrustedSource(params.sourceLabel, params.content);
  return `Extract ALL distinct legitimate career, hackathon, internship, scholarship, certification, voucher, competition, or technology event opportunities described in the source below.

Allowed OppSync categories (prefer exact match if applicable):
${params.availableCategories.join(", ")}

Source Metadata:
- Submitted URL: ${params.sourceUrl ?? "None provided"}

Strict Extraction Rules:
1. If the source lists multiple distinct opportunities (e.g., roundup post, multi-track brochure, Telegram list), return one object per distinct opportunity in "opportunities" (never merge unrelated programs).
2. Never invent dates, stipends, prizes, eligibility, or application links. Use null or [] for any field not explicitly supported.
3. For every date/deadline:
   - Use YYYY-MM-DD in "date".
   - Only set "precision": "datetime" and "dateTimeIso" if an exact closing clock time + timezone is explicitly written. Otherwise use "precision": "date" and "dateTimeIso": null.
4. Generate a 30-60 word "shortDescription" answering: what it is, who organizes it, who can apply, relevant skills, main benefits, deadline (if known), and recommended next action.
5. Fill "detailedBrief" with structured summaries, and put OppSync preparation advice ONLY inside "aiRecommendations" (never mix recommendations into official requirements).
6. Populate "missingFields" with key details missing from the source (e.g., "applicationDeadline", "stipend", "graduationYear").

${fenced}`;
}

export function buildMultimodalExtractionPrompt(params: {
  fileKind: "image" | "pdf";
  fileName: string;
  availableCategories: string[];
}): string {
  return `Analyze the attached ${params.fileKind === "image" ? "poster / screenshot image" : "PDF brochure / rulebook"} (${params.fileName}) and extract all opportunity details visible in the document.

Allowed OppSync categories:
${params.availableCategories.join(", ")}

Strict Rules:
1. Read visible titles, organizers, dates, venues, fees, prizes, eligibility, links, and clearly readable QR-code URLs if explicitly legible.
2. If a QR code or small text is blurry/unreadable, note that in "warnings" and do NOT guess or fabricate a URL.
3. If the document lists multiple competitions/events/internships, output multiple entries in "opportunities".
4. Preserve date-only vs exact-time deadlines accurately. Never invent closing hours or missing fields.`;
}

export function buildOfficialVerificationPrompt(params: {
  title: string;
  organization: string | null;
  submittedUrl: string | null;
  extractedDeadline: string | null;
  extractedAppUrl: string | null;
}): string {
  return `Use Google Search to independently check the official status and official registration details for this opportunity:
- Title: ${params.title}
- Organization: ${params.organization ?? "Unknown"}
- Submitted/Found URL: ${params.submittedUrl ?? "None"}
- Official/Application URL candidate: ${params.extractedAppUrl ?? "None"}
- Extracted Deadline candidate: ${params.extractedDeadline ?? "Unknown"}

Verification Instructions:
1. Search for the official organization domain / official program page.
2. Determine verificationStatus:
   - "officially_verified": confirmed by an official organization domain or official platform announcement matching the active edition.
   - "partially_verified": announcement exists but registration link, current edition dates, or key facts remain unconfirmed.
   - "upcoming_announcement": official announcement exists stating registration opens later.
   - "suspicious": phishing-like domain mismatch, fake urgency, suspicious URL shorteners, or contradictory scam signals.
   - "unverified": insufficient official corroboration found.
3. Determine registrationStatus independently ("open", "upcoming", "closed", "cancelled", "unknown"). Do NOT assume an old accessible form is "open".
4. Record field-level "evidence" items with exact URLs returned by search and short "evidenceExcerpt" snippets. NEVER invent URLs.
5. If sources disagree (e.g., third-party portal says Dec 15 vs official announcement Dec 20), capture both in "conflicts" and recommend the newest supported official value.`;
}

export function buildOpportunityAssistantPrompt(params: {
  question: string;
  opportunity: OpportunityRecord;
  profileSummary: string;
  evidenceSummary: string;
}): string {
  const safeQ = wrapUntrustedSource("user_question", params.question, 1000);
  const safeRecord = wrapUntrustedSource(
    "canonical_opportunity_record",
    JSON.stringify({
      title: params.opportunity.title,
      organization: params.opportunity.organization,
      category: params.opportunity.category?.name ?? params.opportunity.subcategory,
      verification_status: params.opportunity.verification_status,
      registration_status: params.opportunity.registration_status,
      deadline_date: params.opportunity.deadline_date,
      deadline_at: params.opportunity.deadline_at,
      deadline_precision: params.opportunity.deadline_precision,
      eligibility_status: params.opportunity.eligibility_status,
      education_requirements: params.opportunity.education_requirements,
      degree_requirements: params.opportunity.degree_requirements,
      required_skills: params.opportunity.required_skills,
      preferred_skills: params.opportunity.preferred_skills,
      application_url: params.opportunity.application_url,
      official_website_url: params.opportunity.official_website_url,
      stipend_text: params.opportunity.stipend_text,
      prize_text: params.opportunity.prize_text,
      location_text: params.opportunity.location_text,
      participation_mode: params.opportunity.participation_mode,
      detailed_description: params.opportunity.detailed_description,
    }),
    12_000
  );

  return `Answer the user's question about their tracked OppSync opportunity.

Strict Honesty Rules:
- Rely on the canonical opportunity record, stored verification evidence, and user profile summary below.
- Do NOT claim official requirements that are not in the record.
- Put verified facts in "factsFromRecord", optional study/prep advice in "recommendations", and exact URLs used in "citations".

User Career Profile:
${params.profileSummary}

Verification Evidence:
${params.evidenceSummary}

${safeRecord}

${safeQ}`;
}
