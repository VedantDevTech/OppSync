# OppSync Dynamic Scrapy Crawler (`crawler/`)

Scrapy project configured for **Zyte Scrapy Cloud Project `888116`** (`scrapinghub.yml`), respecting `robots.txt`, AutoThrottle, max depth (`2`), max payload (`2 MB`), timeouts (`15s`), and SSRF private-network blocking.

## Security & Secret Rules
- **NEVER commit or embed `SCRAPY_CLOUD_API_KEY` in source files, shell history, or logs.**
- Before running live deployment or tests, rotate any exposed Scrapy Cloud API key and store the fresh key exclusively in server-side `.env.local`.
- Do NOT execute AI-generated arbitrary code; spiders accept only validated JSON/parameter selectors (`allowed_domains`, CSS/XPath selectors).

## Deployment Workflow (Manual Approval Required)
`requirements.txt` is intentionally reserved for extra dependencies beyond Zyte Scrapy Cloud's managed stack (avoiding version splits between pinned `Scrapy` and stack `Twisted`/`pyOpenSSL`). For local development or CI runs outside Zyte, install `requirements-dev.txt`:

```bash
cd crawler
python -m pip install -r requirements-dev.txt
shub login
shub deploy 888116
```

## Running Local Crawler Unit & Runtime Tests
```bash
python -m unittest discover -s crawler/tests -v
```
