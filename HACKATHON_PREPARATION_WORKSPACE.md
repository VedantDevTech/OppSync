# OppSync — Hackathon Preparation Workspace (`HACKATHON_PREPARATION_WORKSPACE.md`)

Implemented in `src/services/hackathons/hackathon-intelligence.service.ts` and `src/services/hackathons/hackathon-workspace.service.ts`.

## Problem Statement Intelligence
- Stores official problem statements (`hackathon_problem_statements`) preserving `official_description`, `deliverables`, `technical_constraints`, `evaluation_criteria`, and `mandatory_technologies`.
- **AI Problem Statement Analyzer (`analyzeProblemStatementWithGemini`)**: Generates a separately labeled `ai_analysis` object (`simpleExplanation`, `coreProblem`, `targetUsers`, `technicalRequirements`, `relevantExistingSkills`, `missingSkills`, `suggestedTechStack`, `complexityEstimate`, `technicalRisks`, `aiDisclaimer`).

## AI Ideation Assistant & Preparation Plans
- **Ideation (`generateHackathonIdeationWithGemini`)**: Produces buildable MVP architecture, Gemini integration ideas, roadmap steps, and demo outline saved into `hackathon_ideas` (`is_ai_generated = true`, ready for Phase 11 Career Assets).
- **Approval-Gated Task Sync (`generate_prep_plan` + `approve_prep_tasks`)**: Gemini creates suggested milestone tasks stored for user inspection first; tasks are only inserted into Daily Task Tracker (`createTask`) after explicit approval.
