from oppsync_crawler.spiders.generic_source_spider import GenericSourceSpider


class EventSpider(GenericSourceSpider):
    name = "event_spider"
    domain_category = "event"
