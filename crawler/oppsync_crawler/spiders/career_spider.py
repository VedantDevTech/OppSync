from oppsync_crawler.spiders.generic_source_spider import GenericSourceSpider


class CareerSpider(GenericSourceSpider):
    name = "career_spider"
    domain_category = "internship"
