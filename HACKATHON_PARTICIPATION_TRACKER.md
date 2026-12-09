# OppSync — Hackathon Participation, Teams & Submissions (`HACKATHON_PARTICIPATION_TRACKER.md`)

## Participation & Audit Trail
- `hackathon_participations` links 1-to-1 with canonical `opportunities` without duplicating dates or core metadata, supporting 20 granular states (`discovered` -> `interested` -> `preparing` -> `team_formation` -> `registered` -> `ps_selected` -> `idea_submitted` -> `prototype_submitted` -> `finalist` -> `winner` / `completed`) and logging transitions in `hackathon_participation_history`.

## Deterministic Team Skill Gap Analysis
- `hackathon_teams` & `hackathon_team_members` store user-entered roles and skills.
- `analyzeTeamSkillGap` evaluates team-size compliance (`required_min_size`–`required_max_size`), covered vs. missing technologies, and unassigned core roles purely from recorded member data.

## Competition Rounds & Submissions
- `hackathon_rounds` tracks independent deadlines and statuses per competition stage.
- `hackathon_submissions` records versioned links (`github_url`, `live_demo_url`, `video_demo_url`, `presentation_url`, `diagram_url`, `doc_url`, `submission_ref`) and computes checklist completion percentage locally without ever claiming external portal submission without user confirmation.
