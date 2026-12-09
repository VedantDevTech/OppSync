# OppSync — Crawler Architecture (`CRAWLER_ARCHITECTURE.md`)

> **Scrapy Project:** [`crawler/oppsync_crawler/`](./crawler/oppsync_crawler)

## 1. Dynamic Declarative Spiders
All spiders inherit from `GenericSourceSpider` (`career_spider`, `hackathon_spider`, `event_spider`, `generic_source_spider`) and accept validated JSON selector rules (`item_selector`, `title_selector`, `link_selector`, `next_page_selector`, `max_pages <= 10`). Arbitrary AI-generated executable Python code is **strictly forbidden**.

## 2. Security & Compliance (`settings.py` & `middlewares.py`)
- `ROBOTSTXT_OBEY = True`, `AUTOTHROTTLE_ENABLED = True`, `DEPTH_LIMIT = 2`, `DOWNLOAD_MAXSIZE = 2097152` (`2 MB`), `DOWNLOAD_TIMEOUT = 15`.
- `SsrfGuardMiddleware` validates URL schemes (`http`/`https`), resolves DNS, rejects loopback/RFC1918/link-local/metadata ranges (`127.0.0.1`, `169.254.169.254`), enforces `allowed_domains`, and re-validates HTTP redirects (`REDIRECT_ENABLED = False`).

## 3. Normalized Items & Synchronization (`pipelines.py` -> Supabase)
`NormalizeAndFingerprintPipeline` outputs consistent fields (`source_identifier`, `source_url`, `canonical_url`, `title`, `organization`, `category`, `available_dates`, `raw_eligibility_text`, `location`, `content_fingerprint` SHA-256, `retrieval_timestamp`, `relevant_evidence`, leaving unknown values `null`). Finished jobs sync into `crawl_jobs` / `crawl_results` (`syncScrapyCrawlJob` / `crawler_sync`).
