# OppSync — Multi-API Security & Prompt Defense (`API_SECURITY.md`)

1. **Server-Side Secrets Only:** Provider credentials (`GROQ_API_KEY`, `TAVILY_API_KEY`, `EXA_API_KEY`, `SERPER_API_KEY`, `FIRECRAWL_API_KEY`, `SCRAPY_CLOUD_API_KEY`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) exist solely inside gitignored `.env.local`. Never prefixed with `NEXT_PUBLIC_` and never stored in `provider_configurations`.
2. **Secret Redaction (`scrubProviderSecrets`):** All HTTP error handlers scrub API token prefixes (`gsk_`, `fc-`, `tvly-`, `AIza`, `AQ.`, `sb_secret_`, 32+ char hex tokens) before persisting `provider_error_logs` or returning JSON responses.
3. **SSRF, DNS & Redirect Protection:** Both Next.js (`src/lib/security/ssrf.ts`) and Python Scrapy (`oppsync_crawler/middlewares.py`) enforce HTTP/HTTPS allowlists, block loopback/private/metadata IPs, and check redirects prior to extraction (`Firecrawl` also runs SSRF pre-validation before `/v1/scrape`).
4. **Prompt-Injection Defense:** Search snippets, HTML, Firecrawl Markdown, and Scrapy output pass through `<untrusted_source_content>` XML boundaries + Zod schema enforcement.
5. **Key Rotation Policy:** Unrotated/missing Scrapy Cloud keys block outbound requests (`key_rotation_required`). Free-tier policy (`AI_BILLING_MODE=free`, `ALLOW_PAID_API_USAGE=false`) prevents unintended paid billing triggers.
