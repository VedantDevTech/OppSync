from oppsync_crawler.spiders.generic_source_spider import GenericSourceSpider


class HackathonSpider(GenericSourceSpider):
    name = "hackathon_spider"
    domain_category = "hackathon"
