import asyncio
import os
import socket
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

CRAWLER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.path.abspath(str(CRAWLER_ROOT)))

from oppsync_crawler import settings
from oppsync_crawler.middlewares import (
    DnsResolutionError,
    IgnoreRequest,
    RobotsFailSafeMiddleware,
    SsrfGuardMiddleware,
    is_private_ip_literal,
    resolve_host_addresses_sync,
    validate_public_url,
    validate_resolved_ips,
)
from oppsync_crawler.pipelines import (
    NormalizeAndFingerprintPipeline,
    compute_record_fingerprint,
    normalize_crawled_record,
)
from oppsync_crawler.spiders.career_spider import CareerSpider
from oppsync_crawler.spiders.event_spider import EventSpider
from oppsync_crawler.spiders.generic_source_spider import (
    GenericSourceSpider,
    parse_validated_source_config,
)
from oppsync_crawler.spiders.hackathon_spider import HackathonSpider

try:
    import scrapy  # noqa: F401
    import warnings
    from scrapy.crawler import CrawlerProcess
    from scrapy.exceptions import ScrapyDeprecationWarning
    from scrapy.http import HtmlResponse, Request
    from scrapy.utils.project import get_project_settings

    HAS_SCRAPY = True
except ImportError:
    HAS_SCRAPY = False


class _DummyStats:
    def __init__(self):
        self.counts: dict[str, int] = {}

    def inc_value(self, key: str, count: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + count


class _DummySpider:
    allowed_domains = ["stripe.com"]


class _DummyMiddlewareManager:
    def __init__(self, middlewares):
        self.middlewares = middlewares


class _DummyDownloader:
    def __init__(self, middlewares):
        self.middleware = _DummyMiddlewareManager(middlewares)


class _DummyEngine:
    def __init__(self, middlewares):
        self.downloader = _DummyDownloader(middlewares)


class _DummyCrawler:
    def __init__(self, middlewares=()):
        self.stats = _DummyStats()
        self.spider = _DummySpider()
        self.engine = _DummyEngine(middlewares)
        self.settings = None


class CrawlerSecurityAndNormalizationTests(unittest.TestCase):
    def test_ssrf_blocks_private_loopback_ipv6_mapped_and_non_http_urls(self):
        self.assertTrue(is_private_ip_literal("127.0.0.1"))
        self.assertTrue(is_private_ip_literal("169.254.169.254"))
        self.assertTrue(is_private_ip_literal("10.0.0.5"))
        self.assertTrue(is_private_ip_literal("::1"))
        self.assertTrue(is_private_ip_literal("fe80::1"))
        self.assertTrue(is_private_ip_literal("::ffff:127.0.0.1"))
        self.assertTrue(is_private_ip_literal("::ffff:169.254.169.254"))
        self.assertFalse(is_private_ip_literal("8.8.8.8"))
        self.assertFalse(is_private_ip_literal("198.202.176.231"))

        with self.assertRaises(ValueError):
            validate_public_url("file:///etc/passwd")
        with self.assertRaises(ValueError):
            validate_public_url("http://169.254.169.254/latest/meta-data/")
        with self.assertRaises(ValueError):
            validate_public_url("https://localhost:3000/api")
        with self.assertRaises(ValueError):
            validate_public_url("https://[::1]/admin")
        with self.assertRaises(ValueError):
            validate_public_url("https://evil.example.com", allowed_domains=["stripe.com"])

        self.assertEqual(
            validate_public_url("https://boards.greenhouse.io/stripe", allowed_domains=["greenhouse.io"]),
            "https://boards.greenhouse.io/stripe",
        )

    def test_dns_validation_handles_public_mixed_and_failed_resolutions_safely(self):
        # 1. Clean public resolution succeeds
        self.assertEqual(
            validate_resolved_ips("stripe.com", ["198.202.176.231", "198.137.150.231"]),
            ["198.202.176.231", "198.137.150.231"],
        )

        # 2. Mixed public + private IPv4 or IPv6 responses MUST fail closed
        with self.assertRaises(ValueError):
            validate_resolved_ips("dual.example.com", ["93.184.216.34", "127.0.0.1"])
        with self.assertRaises(ValueError):
            validate_resolved_ips("dual6.example.com", ["93.184.216.34", "::1"])

        # 3. Empty or failing DNS lookup MUST fail safely without bypassing SSRF
        with self.assertRaises(DnsResolutionError):
            validate_resolved_ips("missing.example.com", [])

        # 4. AF_UNSPEC gaierror (-5 EAI_NODATA) safely falls back to AF_INET and validates public IP
        def fake_getaddrinfo(host, port, family=0, type=0):
            if family == socket.AF_UNSPEC:
                raise socket.gaierror(-5, "No address associated with hostname")
            if family == socket.AF_INET:
                return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("198.202.176.231", port))]
            raise socket.gaierror(-5, "No address associated with hostname")

        with patch("oppsync_crawler.middlewares.socket.getaddrinfo", side_effect=fake_getaddrinfo):
            ips = resolve_host_addresses_sync("stripe.com", port=443)
            self.assertEqual(ips, ["198.202.176.231"])

        # 5. Total gaierror across all families fails safely with DnsResolutionError
        with patch(
            "oppsync_crawler.middlewares.socket.getaddrinfo",
            side_effect=socket.gaierror(-5, "No address associated with hostname"),
        ):
            with self.assertRaises(DnsResolutionError):
                resolve_host_addresses_sync("stripe.com", port=443)

    def test_pipeline_normalizes_missing_fields_and_computes_deterministic_fingerprint(self):
        pipeline = NormalizeAndFingerprintPipeline()
        norm = pipeline.process_item({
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
        # Keep backward-compatible 2-arg call style too
        self.assertEqual(
            normalize_crawled_record({
                "source_url": "https://stripe.com/jobs",
                "canonical_url": "https://stripe.com/jobs/intern-2027",
                "title": "Software Engineering Intern",
                "organization": "Stripe",
                "available_dates": "2027-02-01",
            })["content_fingerprint"],
            norm["content_fingerprint"],
        )

    def test_settings_enforce_robots_autothrottle_telnet_disabled_and_safe_limits(self):
        self.assertTrue(settings.ROBOTSTXT_OBEY)
        self.assertTrue(settings.AUTOTHROTTLE_ENABLED)
        self.assertEqual(settings.DEPTH_LIMIT, 2)
        self.assertEqual(settings.DOWNLOAD_MAXSIZE, 2097152)
        self.assertFalse(settings.COOKIES_ENABLED)
        self.assertFalse(settings.REDIRECT_ENABLED)
        self.assertFalse(settings.TELNETCONSOLE_ENABLED)
        self.assertIn("oppsync_crawler.middlewares.RobotsFailSafeMiddleware", settings.DOWNLOADER_MIDDLEWARES)
        self.assertIn("oppsync_crawler.middlewares.SsrfGuardMiddleware", settings.DOWNLOADER_MIDDLEWARES)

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
    def test_downloader_handlers_middlewares_and_engine_initialize_cleanly_without_spider_deprecations(self):
        project_settings = get_project_settings()
        project_settings.setmodule("oppsync_crawler.settings", priority="project")
        project_settings.set("LOG_ENABLED", False, priority="cmdline")
        project_settings.set("MEMUSAGE_ENABLED", False, priority="cmdline")

        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always", ScrapyDeprecationWarning)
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

                s3_handler = engine.downloader.handlers._get_handler("s3")
                self.assertIn(type(s3_handler).__name__, ("NoneType", "S3DownloadHandler"))

                mw_names = [type(mw).__name__ for mw in engine.downloader.middleware.middlewares]
                self.assertIn("RobotsTxtMiddleware", mw_names)
                self.assertIn("RobotsFailSafeMiddleware", mw_names)
                self.assertIn("SsrfGuardMiddleware", mw_names)
                self.assertIn("RetryMiddleware", mw_names)

                pipeline_names = [type(p).__name__ for p in engine.scraper.itemproc.middlewares]
                self.assertIn("NormalizeAndFingerprintPipeline", pipeline_names)

        spider_arg_warnings = [
            str(w.message)
            for w in caught
            if "requires a spider argument" in str(w.message)
        ]
        self.assertEqual(spider_arg_warnings, [])

    @unittest.skipUnless(HAS_SCRAPY, "Requires Scrapy runtime environment (e.g. crawler/.venv)")
    def test_ssrf_middleware_dns_failure_mixed_ip_rebinding_and_redirect_validation(self):
        # 1. Public resolution passes and pins valid public IPs
        crawler = _DummyCrawler()
        mw = SsrfGuardMiddleware(
            crawler=crawler,
            resolver=lambda host, port: ["198.202.176.231"],
        )
        req = Request("https://stripe.com/careers/search?teams=University", dont_filter=True)
        asyncio.run(mw.process_request(req))
        self.assertIn("198.202.176.231", mw._validated_host_ips["stripe.com"])

        # 2. Connected private IP (DNS rebinding attack) MUST be blocked on process_response
        rebound_resp = HtmlResponse(url=req.url, status=200, body=b"ok", request=req)
        rebound_resp.ip_address = "127.0.0.1"  # type: ignore[assignment]
        with self.assertRaises(IgnoreRequest):
            asyncio.run(mw.process_response(req, rebound_resp))
        self.assertGreaterEqual(crawler.stats.counts.get("ssrf/dns_rebinding_blocked_count", 0), 1)

        # 3. Redirect Location to off-domain or internal metadata IP MUST be blocked
        redir_resp = HtmlResponse(
            url=req.url,
            status=302,
            headers={b"Location": b"http://169.254.169.254/latest/meta-data/"},
            request=req,
        )
        with self.assertRaises(IgnoreRequest):
            asyncio.run(mw.process_response(req, redir_resp))
        self.assertGreaterEqual(crawler.stats.counts.get("ssrf/redirect_blocked_count", 0), 1)

        # 4. Mixed public + private DNS response MUST fail closed
        mixed_crawler = _DummyCrawler()
        mixed_mw = SsrfGuardMiddleware(
            crawler=mixed_crawler,
            resolver=lambda host, port: ["93.184.216.34", "127.0.0.1"],
        )
        with self.assertRaises(IgnoreRequest):
            asyncio.run(mixed_mw.process_request(req))
        self.assertEqual(mixed_crawler.stats.counts.get("ssrf/blocked_count"), 1)

        # 5. DNS lookup failure MUST fail closed cleanly (IgnoreRequest + stats)
        def fail_dns(host, port):
            raise DnsResolutionError(f"DNS failed for {host}")

        fail_crawler = _DummyCrawler()
        fail_mw = SsrfGuardMiddleware(crawler=fail_crawler, resolver=fail_dns)
        with self.assertRaises(IgnoreRequest):
            asyncio.run(fail_mw.process_request(req))
        self.assertEqual(fail_crawler.stats.counts.get("ssrf/dns_failure_count"), 1)
        self.assertEqual(fail_crawler.stats.counts.get("oppsync/network_failure_count"), 1)

    @unittest.skipUnless(HAS_SCRAPY, "Requires Scrapy runtime environment (e.g. crawler/.venv)")
    def test_robots_failsafe_middleware_blocks_when_robots_txt_unavailable(self):
        class _MockRobotsMw:
            def __init__(self, parsers):
                self._parsers = parsers

        _MockRobotsMw.__name__ = "RobotsTxtMiddleware"
        rt_mw = _MockRobotsMw({"stripe.com": None})
        crawler = _DummyCrawler(middlewares=(rt_mw,))
        failsafe = RobotsFailSafeMiddleware(crawler=crawler)

        # Target page must be blocked safely when RobotsTxtMiddleware has None parser
        target_req = Request("https://stripe.com/careers/search?teams=University", dont_filter=True)
        with self.assertRaises(IgnoreRequest):
            failsafe.process_request(target_req)
        self.assertEqual(crawler.stats.counts.get("oppsync/robotstxt_unavailable_count"), 1)
        self.assertEqual(crawler.stats.counts.get("oppsync/network_failure_count"), 1)

        # robots.txt 503 response also fails closed and blocks target requests
        crawler2 = _DummyCrawler()
        failsafe2 = RobotsFailSafeMiddleware(crawler=crawler2)
        robots_req = Request(
            "https://stripe.com/robots.txt",
            meta={"is_robotstxt_request": True, "dont_obey_robotstxt": True},
            dont_filter=True,
        )
        robots_503 = HtmlResponse(url=robots_req.url, status=503, body=b"unavailable", request=robots_req)
        with self.assertRaises(IgnoreRequest):
            failsafe2.process_response(robots_req, robots_503)
        with self.assertRaises(IgnoreRequest):
            failsafe2.process_request(target_req)

        # Valid parsed robots.txt parser (e.g. 200 or 404 Protego object) passes safely
        crawler3 = _DummyCrawler(middlewares=(_MockRobotsMw({"stripe.com": object()}),))
        failsafe3 = RobotsFailSafeMiddleware(crawler=crawler3)
        self.assertIsNone(failsafe3.process_request(target_req))


if __name__ == "__main__":
    unittest.main()
