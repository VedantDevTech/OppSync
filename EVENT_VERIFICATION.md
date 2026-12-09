# OppSync — Event Verification & Gate Rules (`EVENT_VERIFICATION.md`)

## Extended Publication Gate (`discovery_results.publication_gate`)
Reuses `verifyExtractedOpportunity` and `determinePublicationGate` cleanly with event-specific gates:
- `verified_open`: Verified organizer or authorized event registration platform with active open registration.
- `approval_required`: Registration open subject to organizer approval (`approval_status` tracked separately from attendance).
- `waitlist`: Officially confirmed waitlist availability.
- `upcoming`: Verified upcoming edition before registration opens.
- `review_queue` (`Needs Review`): Incomplete dates, unverified third-party posts, or conflicting metadata.
- `closed` / `completed` / `cancelled` / `suspicious`: Preserves exact distinction between registration closure and official cancellation.

## Anti-Fabrication Policy
- Never invents speakers, agendas, registration fees (`unknown` is never treated as `free`), certification vouchers, cloud credits, or attendance certificates.
- Opening an official external registration URL never mutates registration or approval status automatically.
