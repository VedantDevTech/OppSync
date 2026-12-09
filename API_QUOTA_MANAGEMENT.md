# OppSync — Universal Quota & Budget Management (`API_QUOTA_MANAGEMENT.md`)

> Implemented in [`src/lib/intelligence/quotas/universal-quota.ts`](./src/lib/intelligence/quotas/universal-quota.ts) and [`src/lib/intelligence/caching/multi-cache.ts`](./src/lib/intelligence/caching/multi-cache.ts)

## 1. Planning Assumptions vs. Verified Quotas

| Provider | Billing Scope | Initial Planning Assumption | Verification Reality |
| :--- | :--- | :--- | :--- |
| **Gemini** | `model_rpm_rpd` | `15 RPM / 500 RPD` (`3.5/3.1 Flash Lite`), `5 RPM / 20 RPD` (`4 Hydrogen / 3.8`) | Verified live on free tier (`search` grounding disabled) |
| **Groq** | `model_rpm_rpd` | ~`30 RPM / 1,000 RPD / 8K TPM / 200K TPD` | Active models (`openai/gpt-oss-20b`, etc.) verified live; account RPM/RPD subject to Groq console |
| **Tavily** | `monthly_credits` | ~`1,000 credits/mo` (basic `1`, advanced `2`) | Currently `401 API_KEY_INVALID` in live probe — awaiting valid `tvly-...` key |
| **Exa** | `monthly_usd_credit` | ~`$10/mo` credit assumption | Native `costDollars` reported live (`$0.007` per search measured) |
| **Serper** | `lifetime_intro_credits` | ~`2,500` non-renewable searches | Verified live (`1` credit/query); tracked on `lifetime` scope |
| **Firecrawl** | `monthly_credits` | ~`1,000` credits/mo | Verified live (`1` credit/scrape) |
| **Scrapy Cloud** | `compute_units` | `1` free unit (Project `888116`) | Pending key rotation & Student Pack confirmation |

## 2. Threshold Policies & Search Allocation
- **70%:** Informational warning · **85%:** Throttle optional searches · **95%:** Reserve remaining budget strictly for manual/high-priority operations · **100%:** Block quota-consuming provider calls & trigger circuit-breaker cooldown.
- **External Search Budget (`60/day`):** Internships `25`, Hackathons `15`, Events `15`, Manual `5` (`search_cache` hits cost `0` credits).
