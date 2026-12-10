import os
import sys
import unittest
from pathlib import Path

CRAWLER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.path.abspath(str(CRAWLER_ROOT)))

from oppsync_crawler import settings
from oppsync_crawler.middlewares import is_private_ip_literal, validate_public_url
from oppsync_crawler.pipelines import compute_record_fingerprint, normalize_crawled_record
from oppsync_crawler.spiders.career_spider import CareerSpider
from oppsync_crawler.spiders.event_spider import EventSpider
from oppsync_crawler.spiders.generic_source_spider import (
    GenericSourceSpider,
    parse_validated_source_config,
)
from oppsync_crawler.spiders.hackathon_spider import HackathonSpider

try:
    import scrapy  # noqa: F401
    from scrapy.crawler import CrawlerProcess
    from scrapy.http import Request
    from scrapy.utils.project import get_project_settings

    HAS_SCRAPY = True
except ImportError:
    HAS_SCRAPY = False


class CrawlerSecurityAndNormalizationTests(unittest.TestCase):
    def test_ssrf_blocks_private_loopback_and_non_http_urls(self):
        self.assertTrue(is_private_ip_literal("127.0.0.1"))
        self.assertTrue(is_private_ip_literal("169.254.169.254"))
        self.assertTrue(is_private_ip_literal("10.0.0.5"))
        self.assertFalse(is_private_ip_literal("8.8.8.8"))

        with self.assertRaises(ValueError):
            validate_public_url("file:///etc/passwd")
        with self.assertRaises(ValueError):
            validate_public_url("http://169.254.169.254/latest/meta-data/")
        with self.assertRaises(ValueError):
            validate_public_url("https://localhost:3000/api")
        with self.assertRaises(ValueError):
            validate_public_url("https://evil.example.com", allowed_domains=["stripe.com"])

        self.assertEqual(
            validate_public_url("https://boards.greenhouse.io/stripe", allowed_domains=["greenhouse.io"]),
            "https://boards.greenhouse.io/stripe",
        )

    def test_pipeline_normalizes_missing_fields_and_computes_deterministic_fingerprint(self):
        norm = normalize_crawled_record({
            "source_url": "https://stripe.com/jobs",
            "canonical_url": "https://stripe.com/jobs/intern-2027",
            "title": "Software Engineering Intern",
            "organization": "Stripe",
            "available_dates": "2027-02-01",
        })
        self.assertIsNone(norm["description"])
        self.assertIsNone(norm["location"])
        self.assertEqual(
            norm["content_fingerprint"],
            compute_record_fingerprint("https://stripe.com/jobs/intern-2027", "Software Engineering Intern", "2027-02-01"),
        )

    def test_settings_enforce_robots_autothrottle_and_safe_limits(self):
        self.assertTrue(settings.ROBOTSTXT_OBEY)
        self.assertTrue(settings.AUTOTHROTTLE_ENABLED)
        self.assertEqual(settings.DEPTH_LIMIT, 2)
        self.assertEqual(settings.DOWNLOAD_MAXSIZE, 2097152)
        self.assertFalse(settings.COOKIES_ENABLED)
        self.assertFalse(settings.REDIRECT_ENABLED)

    def test_declarative_config_validates_bounds_and_spiders_instantiate(self):
        cfg = parse_validated_source_config('{"max_pages": 999, "item_selector": ".job-card"}')
        self.assertEqual(cfg["max_pages"], 3)
        self.assertEqual(cfg["item_selector"], ".job-card")

        for spider_cls in (CareerSpider, HackathonSpider, EventSpider, GenericSourceSpider):
            spider = spider_cls(
                start_url="https://devpost.com/hackathons",
                organization="Devpost",
            )
            self.assertEqual(spider.allowed_domains, ["devpost.com"])

    def test_zyte_packaging_avoids_split_brain_scrapy_and_invalid_stack_keys(self):
        active_req_lines = [
            line.strip().lower()
            for line in (CRAWLER_ROOT / "requirements.txt").read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        ]
        for pkg in ("scrapy", "twisted", "pyopenssl", "cryptography", "shub", "lxml"):
            self.assertFalse(
                any(line.startswith(pkg) for line in active_req_lines),
                f"Active requirement line overrides stack-managed package: {pkg}",
            )

        active_yml_lines = [
            line
            for line in (CRAWLER_ROOT / "scrapinghub.yml").read_text(encoding="utf-8").splitlines()
            if line.strip() and not line.strip().startswith("#")
        ]
        self.assertTrue(any(line.strip() == "project: 888116" for line in active_yml_lines))
        self.assertFalse(any("2.12-20250101" in line for line in active_yml_lines))
        self.assertFalse(any(line.strip().startswith("scrapy:") for line in active_yml_lines))


class CrawlerRuntimeInitializationRegressionTests(unittest.TestCase):
    @unittest.skipUnless(HAS_SCRAPY, "Requires Scrapy runtime environment (e.g. crawler/.venv)")
    def test_downloader_handlers_middlewares_and_engine_initialize_cleanly(self):
        project_settings = get_project_settings()
        project_settings.setmodule("oppsync_crawler.settings", priority="project")
        project_settings.set("LOG_ENABLED", False, priority="cmdline")
        project_settings.set("MEMUSAGE_ENABLED", False, priority="cmdline")

        process = CrawlerProcess(project_settings, install_root_handler=False)
        for spider_cls in (CareerSpider, HackathonSpider, EventSpider, GenericSourceSpider):
            crawler = process.create_crawler(spider_cls)
            process.crawl(
                crawler,
                start_url="https://stripe.com/careers/search?teams=University",
                organization="Stripe",
                source_id="runtime-regression-check",
            )
            engine = crawler.engine
            self.assertIsNotNone(engine)

            http_handler = engine.downloader.handlers._get_handler("http")
            https_handler = engine.downloader.handlers._get_handler("https")
            self.assertEqual(type(http_handler).__name__, "HTTP11DownloadHandler")
            self.assertEqual(type(https_handler).__name__, "HTTP11DownloadHandler")

            # Verify optional S3 handler never raises _setAcceptableProtocols ImportError
            s3_handler = engine.downloader.handlers._get_handler("s3")
            self.assertIn(type(s3_handler).__name__, ("NoneType", "S3DownloadHandler"))

            mw_names = [type(mw).__name__ for mw in engine.downloader.middleware.middlewares]
            self.assertIn("RobotsTxtMiddleware", mw_names)
            self.assertIn("SsrfGuardMiddleware", mw_names)
            self.assertIn("RetryMiddleware", mw_names)

            pipeline_names = [type(p).__name__ for p in engine.scraper.itemproc.middlewares]
            self.assertIn("NormalizeAndFingerprintPipeline", pipeline_names)

            ssrf_mw = next(
                mw for mw in engine.downloader.middleware.middlewares
                if type(mw).__name__ == "SsrfGuardMiddleware"
            )
            with self.assertRaises(ValueError):
                ssrf_mw.process_request(
                    Request("http://169.254.169.254/latest/meta-data/", dont_filter=True),
                    crawler.spider,
                )


if __name__ == "__main__":
    unittest.main()
