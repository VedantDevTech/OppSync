import ipaddress
import socket
from urllib.parse import urlparse


BLOCKED_HOSTS = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "169.254.169.254",
}


def is_private_ip_literal(ip_str: str) -> bool:
    clean = ip_str.split("%")[0].strip()
    try:
        ip = ipaddress.ip_address(clean)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_url(url: str, allowed_domains: list[str] | None = None, resolve_dns: bool = False) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"Blocked non-HTTP URL scheme: {parsed.scheme}")
    host = (parsed.hostname or "").lower()
    if not host or host in BLOCKED_HOSTS:
        raise ValueError(f"Blocked internal/metadata hostname: {host}")

    try:
        ipaddress.ip_address(host)
        if is_private_ip_literal(host):
            raise ValueError(f"Blocked private IP literal: {host}")
    except ValueError as exc:
        if "Blocked" in str(exc):
            raise
        if resolve_dns:
            infos = socket.getaddrinfo(host, None)
            for info in infos:
                addr = info[4][0]
                if is_private_ip_literal(addr):
                    raise ValueError(f"Blocked private DNS target {host} -> {addr}")

    if allowed_domains:
        norm_allowed = [d.lower().lstrip(".") for d in allowed_domains if d.strip()]
        if not any(host == d or host.endswith(f".{d}") for d in norm_allowed):
            raise ValueError(f"Domain {host} is outside configured allowlist")

    return parsed.geturl()


class SsrfGuardMiddleware:
    """Scrapy downloader middleware blocking non-public targets and unsafe redirects."""

    def process_request(self, request, spider):
        allowed = getattr(spider, "allowed_domains", None)
        validate_public_url(request.url, allowed_domains=allowed, resolve_dns=True)
        return None

    def process_response(self, request, response, spider):
        if response.status in (301, 302, 303, 307, 308):
            location = response.headers.get("Location")
            if location:
                loc_str = location.decode("utf-8", errors="ignore")
                allowed = getattr(spider, "allowed_domains", None)
                validate_public_url(response.urljoin(loc_str), allowed_domains=allowed, resolve_dns=True)
        return response
