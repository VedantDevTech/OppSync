# OppSync — Zyte Scrapy Cloud Setup (`SCRAPY_CLOUD_SETUP.md`)

> **Status:** `Temporarily Deferred Until Phase 13 — Cloud Automation (Not Verified Live)` (`ENABLE_SCRAPY_CLOUD=false`)  
> **Project ID:** `888116` · **Project Name:** `OppSync`  
> **Directory:** [`crawler/`](./crawler) · **Deploy Branch:** `scrapy-cloud-deploy` (`90b9619`)

> [!NOTE]
> Live Zyte Scrapy Cloud execution is paused under `ENABLE_SCRAPY_CLOUD=false` because cloud job `888116/1/4` encountered `socket.gaierror: [Errno -5] No address associated with hostname` inside Zyte's container before async Twisted DNS + `AF_INET` fallback + `RobotsFailSafeMiddleware` hardening (`90b9619`). All crawler code, Git branches, tests, and SSRF protections are preserved cleanly for Phase 13 resumption.

## 1. Security Prerequisite (API Key Rotation)
Because a prior Scrapy Cloud API key was visible in a screenshot, OppSync refuses live Scrapy Cloud API calls whenever `SCRAPY_CLOUD_API_KEY` is empty or unrotated (`key_rotation_required` in Control Center).
1. Generate a fresh rotated API key inside the Zyte Scrapy Cloud dashboard.
2. Confirm your GitHub Student Developer Pack / free unit entitlement (`1` free concurrent unit, `SCRAPY_CLOUD_MAX_CONCURRENT_JOBS=1`).
3. Store the rotated key strictly in server-side `.env.local` (`SCRAPY_CLOUD_API_KEY=...`).

## 2. Deployment Procedure (Manual Approval Required)

### Preferred Options When Developing on Windows (`crawler/` Subdirectory)
Because the Python crawler lives inside the [`crawler/`](./crawler) subdirectory (keeping the Next.js repository root clean) and Windows Application Control may restrict local `pip.exe` / `shub` CLI installs, note that Zyte Scrapy Cloud's **native "Deploy from GitHub"** connector expects `scrapy.cfg` and `requirements.txt` at the **repository root**, not inside a subdirectory.

Use either non-destructive deployment path after explicit user confirmation of free Student Developer Pack entitlement:

1. **Option A — Subtree Branch for Native Zyte GitHub Deploy (No CI runner needed):**
   Create and push a clean deployment branch containing only `crawler/` at root, then point Zyte Dashboard → *Code & Deploys → Deploy from GitHub* to that branch:
   ```bash
   git subtree split --prefix=crawler -b scrapy-cloud-deploy
   git push origin scrapy-cloud-deploy
   ```
2. **Option B — GitHub Actions CI (`ubuntu-latest`, subdirectory-aware):**
   Store your rotated key as GitHub Repository Secret `SHUB_APIKEY` and trigger `cd crawler && shub login --api-key "$SHUB_APIKEY" && shub deploy 888116` manually via `workflow_dispatch`.
3. **Option C — Interactive CLI (macOS/Linux or permitted host):**
   ```bash
   cd crawler
   python -m pip install -r requirements-dev.txt
   shub login
   shub deploy 888116
   ```

*Keep `requirements.txt` free of conflicting `Scrapy`/`Twisted`/`pyOpenSSL`/`shub` pins so Zyte's managed stack keeps framework versions aligned. Never embed API keys inside `scrapinghub.yml`, `scrapy.cfg`, CLI arguments, or Git. Keep `SCRAPY_CLOUD_AUTO_DEPLOY=false` until explicitly approved.*

## 3. Step-by-Step Zyte Dashboard GitHub Connection & Entitlement Check
1. Open **Zyte Dashboard → Scrapy Cloud → OppSync (Project `888116`) → Code & Deploys → Deploy from GitHub**.
2. Select repository **`VedantDevTech/OppSync`** (Private).
3. Under **Branch**, select **`scrapy-cloud-deploy`** *(do **not** select `main`, which holds the root Next.js app; `scrapy-cloud-deploy` places `scrapy.cfg`, `scrapinghub.yml`, and `requirements.txt` at root via `git subtree split`)*.
4. Leave automatic deploys paused until you confirm your free entitlement below.
5. Open **Organization / Billing / Plan** (or Project `888116` Settings → Units) and verify:
   - Free Scrapy Cloud unit (`1` free unit via Free tier or verified **GitHub Student Developer Pack**).
   - **Zyte API / Paid Smart Proxy Manager** remains disabled (`ALLOW_PAID_API_USAGE=false`).
6. Confirm entitlement and approve deployment before clicking **Deploy** in Zyte or triggering a controlled `1`-job crawl (`career_spider` / `hackathon_spider` / `event_spider` / `generic_source_spider`).

*Never embed API keys inside `scrapinghub.yml`, `scrapy.cfg`, CLI arguments, or Git. Keep `SCRAPY_CLOUD_AUTO_DEPLOY=false` until explicitly approved.*
