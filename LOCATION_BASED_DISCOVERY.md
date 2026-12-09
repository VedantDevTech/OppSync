# OppSync — Location-Based Event Discovery (`LOCATION_BASED_DISCOVERY.md`)

Implemented in `supabase/migrations/202612060003_phase8_events_intelligence.sql` (`event_preferences`), `src/services/events/event-discovery.service.ts` (`buildEventSearchQueries`), and `src/services/events/event-intelligence.service.ts` (`computeStraightLineDistanceKm`).

## Configurable Priority Tiers (Zero Hardcoded Cities)
Every user configures their own location hierarchy without requiring device GPS access:
- **Priority 1 — Local Cities** (`current_city`, `preferred_cities`)
- **Priority 2 — Regional Cities** (`regional_cities`, `preferred_states`)
- **Priority 3 — National Hubs** (`national_cities`, `preferred_countries`)
- **Priority 4 — International / Online** (`allow_online`, `include_national_flagship_outside_radius`)

## Honest Coordinate & Travel Policy
- `computeStraightLineDistanceKm` computes Haversine straight-line distance in kilometers **only** when valid latitude/longitude coordinates exist (`null` otherwise).
- OppSync explicitly distinguishes straight-line distance from actual transit time and never invents distances, coordinates, or ticket/travel costs.
