import json
from typing import Any
from urllib.parse import urlparse

try:
    import scrapy
    SpiderBase = scrapy.Spider
except ImportError:  # Allows running pure unit tests offline without Scrapy wheel
    class SpiderBase:  # type: ignore[no-redef]
        name = "base"
        allowed_domains: list[str] = []


from oppsync_crawler.items import OpportunityCrawlRecord
from oppsync_crawler.middlewares import validate_public_url


DEFAULT_CONFIG: dict[str, Any] = {
    "item_selector": "a[href]",
    "title_selector": "::text",
    "link_selector": "::attr(href)",
    "next_page_selector": "a[rel='next']::attr(href)",
    "max_pages": 3,
}


def parse_validated_source_config(raw_config_json: str | None) -> dict[str, Any]:
    """Parses declarative CSS/pagination rules safely without ever executing code."""
    if not raw_config_json:
        return dict(DEFAULT_CONFIG)
    loaded = json.loads(raw_config_json)
    if not isinstance(loaded, dict):
        raise ValueError("Source configuration must be a JSON object.")

    max_pages = int(loaded.get("max_pages", DEFAULT_CONFIG["max_pages"]))
    if max_pages < 1 or max_pages > 10:
        max_pages = 3

    return {
        "item_selector": str(loaded.get("item_selector", DEFAULT_CONFIG["item_selector"]))[:180],
        "title_selector": str(loaded.get("title_selector", DEFAULT_CONFIG["title_selector"]))[:180],
        "link_selector": str(loaded.get("link_selector", DEFAULT_CONFIG["link_selector"]))[:180],
        "next_page_selector": str(
            loaded.get("next_page_selector", DEFAULT_CONFIG["next_page_selector"])
        )[:180],
        "max_pages": max_pages,
    }


class GenericSourceSpider(SpiderBase):
    name = "generic_source_spider"
    domain_category = "general"

    def __init__(
        self,
        start_url: str | None = None,
        organization: str | None = None,
        source_id: str | None = None,
        source_config_json: str | None = None,
        *args: Any,
        **kwargs: Any,
    ):
        super().__init__(*args, **kwargs)
        self.start_urls = [validate_public_url(start_url)] if start_url else []
        self.organization = organization
        self.source_id = source_id
        self.source_config = parse_validated_source_config(source_config_json)
        if self.start_urls:
            host = urlparse(self.start_urls[0]).hostname or ""
            self.allowed_domains = [host.lower()]
        self.pages_visited = 0

    def parse(self, response: Any):
        self.pages_visited += 1
        item_sel = self.source_config["item_selector"]

        # Prefer Schema.org JSON-LD when published on page
        for script_body in response.css('script[type="application/ld+json"]::text').getall():
            try:
                parsed = json.loads(script_body)
                entries = parsed if isinstance(parsed, list) else [parsed]
                for entry in entries:
                    if not isinstance(entry, dict):
                        continue
                    title = entry.get("title") or entry.get("name")
                    url = entry.get("url") or response.url
                    if title and url:
                        yield OpportunityCrawlRecord(
                            source_identifier=self.source_id,
                            source_url=response.url,
                            canonical_url=response.urljoin(str(url)),
                            title=str(title),
                            organization=self.organization,
                            category=self.domain_category,
                            description=str(entry.get("description") or "")[:1000] or None,
                            application_url=response.urljoin(str(url)),
                            available_dates=entry.get("validThrough") or entry.get("startDate"),
                            relevant_evidence="Extracted from Schema.org JSON-LD.",
                        )
            except Exception:
                continue

        # Fallback declarative CSS selector extraction
        for node in response.css(item_sel)[:40]:
            title = " ".join(node.css(self.source_config["title_selector"]).getall()).strip()
            href = node.css(self.source_config["link_selector"]).get()
            if not title or len(title) < 5 or not href:
                continue
            abs_url = response.urljoin(href)
            if urlparse(abs_url).scheme not in ("http", "https"):
                continue
            yield OpportunityCrawlRecord(
                source_identifier=self.source_id,
                source_url=response.url,
                canonical_url=abs_url,
                title=title,
                organization=self.organization,
                category=self.domain_category,
                application_url=abs_url,
                relevant_evidence=f"Extracted via declarative selector on {response.url}",
            )

        if self.pages_visited < self.source_config["max_pages"]:
            next_href = response.css(self.source_config["next_page_selector"]).get()
            if next_href:
                next_url = response.urljoin(next_href)
                try:
                    validate_public_url(next_url, allowed_domains=self.allowed_domains)
                    yield response.follow(next_url, callback=self.parse)
                except ValueError:
                    return
