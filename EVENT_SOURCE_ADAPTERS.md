# OppSync — Event Source Adapters (`EVENT_SOURCE_ADAPTERS.md`)

Extended in `src/services/discovery/adapters.service.ts` alongside Internship & Hackathon adapters.

| Platform / Feed | Adapter Name | Method & Actual Capabilities |
| :--- | :--- | :--- |
| `meetup.com` | `meetup_limited_portal` | Marks JS/login restrictions honestly (`limited_access`) and routes to Google Search Grounding / Smart Import without scraping behind logins. |
| `lu.ma` / `luma.com` | `luma_public` | Inspects public HTML, Schema.org Event JSON-LD (`extractJsonLdEvents`), and RSS/meta previews. |
| `eventbrite.*` | `eventbrite_portal` | Extracts public Schema.org Event JSON-LD and accessible HTML cleanly within SSRF limits. |
| `townscript.com` | `townscript_portal` | Inspects accessible HTML & JSON-LD event metadata, falling back to Search Grounding on SPA walls. |
| `gdg.community.dev` | `gdg_community_portal` | Extracts public GDG chapter event pages and JSON-LD summaries. |
| `aws.amazon.com/events` | `aws_community_events` | Reads public AWS Summits / event hubs cleanly. |
| `events.microsoft.com` / Reactor | `microsoft_events_portal` | Inspects public Microsoft Reactor workshops and Build/Ignite hubs. |
| `.ics` calendar URLs | `ics_calendar_feed` | Parses `BEGIN:VEVENT` calendar feeds deterministically via `parseIcsFeedListings`. |
