BOT_NAME = "oppsync_crawler"

SPIDER_MODULES = ["oppsync_crawler.spiders"]
NEWSPIDER_MODULE = "oppsync_crawler.spiders"

ROBOTSTXT_OBEY = True
CONCURRENT_REQUESTS = 4
CONCURRENT_REQUESTS_PER_DOMAIN = 1
DOWNLOAD_DELAY = 1.5
DOWNLOAD_TIMEOUT = 15
DOWNLOAD_MAXSIZE = 2097152  # 2 MB cap
DEPTH_LIMIT = 2

AUTOTHROTTLE_ENABLED = True
AUTOTHROTTLE_START_DELAY = 1.0
AUTOTHROTTLE_MAX_DELAY = 10.0
AUTOTHROTTLE_TARGET_CONCURRENCY = 1.0

COOKIES_ENABLED = False
REDIRECT_ENABLED = False  # Validated explicit redirects via SsrfGuardMiddleware
TELNETCONSOLE_ENABLED = False  # Disabled in production for security
DNSCACHE_ENABLED = True
DNS_TIMEOUT = 30.0

USER_AGENT = "OppSyncCrawler/1.0 (+https://oppsync.example.com/crawler-policy)"

DOWNLOADER_MIDDLEWARES = {
    "oppsync_crawler.middlewares.RobotsFailSafeMiddleware": 110,
    "oppsync_crawler.middlewares.SsrfGuardMiddleware": 543,
}

ITEM_PIPELINES = {
    "oppsync_crawler.pipelines.NormalizeAndFingerprintPipeline": 300,
}

FEED_EXPORT_ENCODING = "utf-8"
