from dataclasses import dataclass, asdict
from typing import Any, Optional


@dataclass
class OpportunityCrawlRecord:
    source_identifier: Optional[str] = None
    source_url: Optional[str] = None
    canonical_url: Optional[str] = None
    title: Optional[str] = None
    organization: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    application_url: Optional[str] = None
    available_dates: Optional[str] = None
    raw_eligibility_text: Optional[str] = None
    location: Optional[str] = None
    content_fingerprint: Optional[str] = None
    retrieval_timestamp: Optional[str] = None
    relevant_evidence: Optional[str] = None
    extraction_status: str = "extracted"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)
