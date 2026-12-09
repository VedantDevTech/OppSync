# OppSync — Background Discovery Worker Architecture (`DISCOVERY_WORKER.md`)

## Design Goals (Docker Compatibility Pre-Phase 12.5)
`src/services/discovery/discovery-worker.service.ts` implements a stateless, persistent PostgreSQL job queue (`public.discovery_jobs`) designed so the web tier and background discovery workers can run independently inside Phase 12.5 Docker containers without refactoring core business logic.

## PostgreSQL Queue & Claim RPC
In `supabase/migrations/202612060001_phase6_internships_discovery.sql`:
- `discovery_jobs` tracks `job_type`, `status`, `current_stage`, `attempts`, `max_attempts`, `scheduled_for`, `locked_at`, `idempotency_key`, and `error_detail`.
- `public.claim_due_discovery_jobs(p_limit integer, p_lease_seconds integer)` uses `FOR UPDATE SKIP LOCKED` to guarantee safe concurrent claiming across multiple worker processes without duplicate execution.
- `enqueueDiscoveryJob` prevents duplicate queued work using `(user_id, idempotency_key)` upserts.

## Graceful Recovery & Idempotency
- Failed jobs increment `attempts` and either requeue with linear backoff (`attempts < max_attempts`) or mark `failed` with `error_detail`.
- Worker execution avoids local filesystem persistence, relies solely on environment variables + Supabase PostgreSQL + Gemini API, and handles Phase 6 (`source_scan`), Phase 7 (`hackathon_source_scan`, `hackathon_source_test_scan`), and Phase 8 (`event_source_scan`, `event_source_test_scan`) deterministically without blocking sibling queues on failed jobs.
