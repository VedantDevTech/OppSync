# OppSync — AI Search Agents (`AI_SEARCH_AGENTS.md`)

## Purpose
AI Search Agents let users save recurring natural-language discovery briefs stored in `public.discovery_agents` across `domain_type = 'internship'`, `domain_type = 'hackathon'` (`/api/v1/hackathons/agents`), and `domain_type = 'event'` (`/api/v1/events/agents`).

## Natural-Language Parsing
`parseNaturalLanguageSearchAgent` uses Gemini (`parsedAgentConfigSchema`) to translate plain prompts such as:
> *"Find paid Backend and Cloud internships for Summer 2027 in Bengaluru or Remote, excluding senior roles"*

into normalized structured arrays:
- `target_roles`
- `target_companies`
- `preferred_locations`
- `search_keywords`
- `excluded_keywords`

If `GEMINI_API_KEY` is unavailable during draft creation, creation gracefully degrades to deterministic prompt defaults so agents can still be saved and edited.

## Supported Agent Controls (`/api/v1/internships/agents/[id]`)
- **Run Now**: Executes `runAutonomousInternshipDiscovery` scoped to that agent's extracted roles/companies/locations.
- **Activate / Pause**: Controls `status` (`active`, `paused`, `draft`) and `next_run_at`.
- **Duplicate**: Clones agent configuration as a `draft`.
- **Delete**: Removes the agent without deleting any saved canonical `opportunities`.
