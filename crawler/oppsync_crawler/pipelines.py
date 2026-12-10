import hashlib
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse


def compute_record_fingerprint(canonical_url: str, title: str, available_dates: str | None) -> str:
    seed = f"{canonical_url.strip().lower()}|{title.strip().lower()}|{(available_dates or '').strip()}"
    return hashlib.sha256(seed.encode("utf-8")).hexdigest()


def normalize_crawled_record(raw: dict[str, Any]) -> dict[str, Any]:
    canonical = (raw.get("canonical_url") or raw.get("source_url") or "").strip()
    title = (raw.get("title") or "").strip()
    if not canonical or not title:
        raise ValueError("Crawled item must contain canonical_url and title.")

    parsed = urlparse(canonical)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Invalid non-HTTP canonical URL.")

    dates = raw.get("available_dates") or None
    now_iso = datetime.now(timezone.utc).isoformat()

    return {
        "source_identifier": raw.get("source_identifier") or None,
        "source_url": raw.get("source_url") or canonical,
        "canonical_url": canonical,
        "title": title[:240],
        "organization": (raw.get("organization") or None),
        "category": (raw.get("category") or None),
        "description": (raw.get("description") or None),
        "application_url": (raw.get("application_url") or canonical),
        "available_dates": dates,
        "raw_eligibility_text": (raw.get("raw_eligibility_text") or None),
        "location": (raw.get("location") or None),
        "content_fingerprint": compute_record_fingerprint(canonical, title, dates),
        "retrieval_timestamp": raw.get("retrieval_timestamp") or now_iso,
        "relevant_evidence": (raw.get("relevant_evidence") or None),
        "extraction_status": raw.get("extraction_status") or "extracted",
    }


class NormalizeAndFingerprintPipeline:
    """Scrapy pipeline normalizing fields, keeping unknown values null, and hashing fingerprints."""

    def __init__(self, crawler=None):
        self.crawler = crawler

    @classmethod
    def from_crawler(cls, crawler):
        return cls(crawler=crawler)

    def process_item(self, item, spider=None):
        raw = item.to_dict() if hasattr(item, "to_dict") else dict(item)
        return normalize_crawled_record(raw)
