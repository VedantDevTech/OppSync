import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from oppsync_crawler import settings
from oppsync_crawler.middlewares import is_private_ip_literal, validate_public_url
from oppsync_crawler.pipelines import compute_record_fingerprint, normalize_crawled_record
from oppsync_crawler.spiders.career_spider import CareerSpider
from oppsync_crawler.spiders.generic_source_spider import (
    GenericSourceSpider,
    parse_validated_source_config,
)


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

    def test_declarative_config_validates_bounds_and_spiders_instantiate(self):
        cfg = parse_validated_source_config('{"max_pages": 999, "item_selector": ".job-card"}')
        self.assertEqual(cfg["max_pages"], 3)
        self.assertEqual(cfg["item_selector"], ".job-card")

        spider = GenericSourceSpider(
            start_url="https://devpost.com/hackathons",
            organization="Devpost",
        )
        self.assertEqual(spider.allowed_domains, ["devpost.com"])


if __name__ == "__main__":
    unittest.main()
