import ipaddress
import logging
import socket
from typing import Any
from urllib.parse import urlparse

try:
    from scrapy.exceptions import IgnoreRequest
    from twisted.internet import defer, threads
    from twisted.internet.interfaces import IHostnameResolver, IResolutionReceiver
    from zope.interface import implementer

    HAS_SCRAPY_TWISTED = True
except ImportError:  # Allows importing pure SSRF helpers offline without Scrapy/Twisted
    HAS_SCRAPY_TWISTED = False

    class IgnoreRequest(Exception):  # type: ignore[no-redef]
        pass


logger = logging.getLogger(__name__)

BLOCKED_HOSTS = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
    "metadata",
    "169.254.169.254",
}


class DnsResolutionError(OSError):
    """Raised when public DNS resolution fails safely without returning usable addresses."""


def is_private_ip_literal(ip_str: str) -> bool:
    clean = ip_str.split("%")[0].strip()
    try:
        ip = ipaddress.ip_address(clean)
    except ValueError:
        return True

    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        mapped = ip.ipv4_mapped
        if (
            mapped.is_private
            or mapped.is_loopback
            or mapped.is_link_local
            or mapped.is_multicast
            or mapped.is_reserved
            or mapped.is_unspecified
        ):
            return True

    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def _dedupe_ips(ips: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in ips:
        clean = raw.split("%")[0].strip()
        if not clean or clean in seen:
            continue
        seen.add(clean)
        out.append(clean)
    return out


def validate_resolved_ips(host: str, ips: list[str]) -> list[str]:
    cleaned = _dedupe_ips(ips)
    if not cleaned:
        raise DnsResolutionError(f"DNS resolution returned no IP addresses for {host}")
    for addr in cleaned:
        if is_private_ip_literal(addr):
            raise ValueError(f"Blocked private DNS target {host} -> {addr}")
    return cleaned


def resolve_host_addresses_sync(
    host: str,
    port: int = 443,
    resolver: Any = None,
) -> list[str]:
    """Resolves all public IPv4/IPv6 addresses for *host* and blocks any private/reserved hit.

    Uses explicit port + SOCK_STREAM hints on AF_UNSPEC first, and falls back to
    explicit AF_INET / AF_INET6 lookups if dual-stack hints raise gaierror (such as
    glibc EAI_NODATA -5 inside IPv4-only Linux containers). Never bypasses private-IP checks.
    """
    if resolver is not None:
        raw_ips = list(resolver(host, port))
        return validate_resolved_ips(host, raw_ips)

    collected: list[str] = []
    last_err: OSError | None = None

    try:
        infos = socket.getaddrinfo(host, port, socket.AF_UNSPEC, socket.SOCK_STREAM)
        collected.extend(info[4][0] for info in infos if info and len(info) >= 5 and info[4])
    except socket.gaierror as exc:
        last_err = exc

    if not collected:
        for family in (socket.AF_INET, socket.AF_INET6):
            try:
                infos = socket.getaddrinfo(host, port, family, socket.SOCK_STREAM)
                collected.extend(
                    info[4][0] for info in infos if info and len(info) >= 5 and info[4]
                )
            except socket.gaierror as exc:
                last_err = exc

    if not collected:
        raise DnsResolutionError(
            f"DNS resolution failed for {host}: {last_err or 'no addresses resolved'}"
        ) from last_err

    return validate_resolved_ips(host, collected)


def _check_url_syntax_and_allowlist(
    url: str,
    allowed_domains: list[str] | None = None,
) -> tuple[str, str, int, bool]:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError(f"Blocked non-HTTP URL scheme: {parsed.scheme}")
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host or host in BLOCKED_HOSTS:
        raise ValueError(f"Blocked internal/metadata hostname: {host}")

    is_ip_literal = False
    try:
        ipaddress.ip_address(host)
        is_ip_literal = True
        if is_private_ip_literal(host):
            raise ValueError(f"Blocked private IP literal: {host}")
    except ValueError as exc:
        if "Blocked" in str(exc):
            raise

    if allowed_domains:
        norm_allowed = [d.lower().lstrip(".").rstrip(".") for d in allowed_domains if d.strip()]
        if not any(host == d or host.endswith(f".{d}") for d in norm_allowed):
            raise ValueError(f"Domain {host} is outside configured allowlist")

    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    return parsed.geturl(), host, port, is_ip_literal


def validate_public_url(
    url: str,
    allowed_domains: list[str] | None = None,
    resolve_dns: bool = False,
    resolver: Any = None,
) -> str:
    clean_url, host, port, is_ip_literal = _check_url_syntax_and_allowlist(
        url, allowed_domains=allowed_domains
    )
    if resolve_dns and not is_ip_literal:
        resolve_host_addresses_sync(host, port=port, resolver=resolver)
    return clean_url


if HAS_SCRAPY_TWISTED:

    @implementer(IResolutionReceiver)
    class _TwistedAddressCollector:
        def __init__(self, d: "defer.Deferred[list[str]]"):
            self._deferred = d
            self._ips: list[str] = []

        def resolutionBegan(self, resolution) -> None:  # noqa: N802
            return None

        def addressResolved(self, address) -> None:  # noqa: N802
            host_ip = getattr(address, "host", None)
            if host_ip:
                self._ips.append(str(host_ip))

        def resolutionComplete(self) -> None:  # noqa: N802
            if not self._deferred.called:
                self._deferred.callback(self._ips)


async def _resolve_via_twisted_and_sync_fallback(
    host: str,
    port: int,
    timeout: float = 30.0,
) -> list[str]:
    """Resolves public IPs asynchronously via Twisted's nameResolver / threadpool."""
    if not HAS_SCRAPY_TWISTED:
        return resolve_host_addresses_sync(host, port=port)

    from twisted.internet import reactor

    resolved: list[str] = []
    errors: list[str] = []

    name_resolver = getattr(reactor, "nameResolver", None)
    if name_resolver is not None and IHostnameResolver.providedBy(name_resolver):
        d: defer.Deferred[list[str]] = defer.Deferred()
        collector = _TwistedAddressCollector(d)
        cancel_call = reactor.callLater(
            timeout,
            lambda: d.errback(DnsResolutionError(f"Twisted nameResolver timeout for {host}"))
            if not d.called
            else None,
        )
        try:
            name_resolver.resolveHostName(
                collector,
                host,
                portNumber=port,
                transportSemantics="TCP",
            )
            ips = await d
            resolved.extend(ips)
        except Exception as exc:
            errors.append(f"nameResolver: {exc}")
        finally:
            if cancel_call.active():
                cancel_call.cancel()

    if not resolved:
        try:
            ips = await threads.deferToThread(resolve_host_addresses_sync, host, port)
            resolved.extend(ips)
        except Exception as exc:
            errors.append(f"threadpool_getaddrinfo: {exc}")

    if not resolved and hasattr(reactor, "resolve"):
        try:
            ipv4 = await reactor.resolve(host, timeout=(min(10, max(1, int(timeout))),))
            if ipv4:
                resolved.append(str(ipv4))
        except Exception as exc:
            errors.append(f"reactor_resolve: {exc}")

    if not resolved:
        raise DnsResolutionError(
            f"All asynchronous DNS resolvers failed for {host} ({'; '.join(errors) or 'no records'})"
        )

    return validate_resolved_ips(host, resolved)


class RobotsFailSafeMiddleware:
    """Fails closed when robots.txt permissions cannot be established safely."""

    def __init__(self, crawler=None):
        self.crawler = crawler
        self._unavailable_hosts: set[str] = set()

    @classmethod
    def from_crawler(cls, crawler):
        return cls(crawler=crawler)

    def _inc_stat(self, key: str) -> None:
        if self.crawler is not None and getattr(self.crawler, "stats", None) is not None:
            self.crawler.stats.inc_value(key)

    def _find_robotstxt_parsers(self) -> dict[str, Any] | None:
        if self.crawler is None:
            return None
        engine = getattr(self.crawler, "engine", None)
        downloader = getattr(engine, "downloader", None)
        mw_mgr = getattr(downloader, "middleware", None)
        middlewares = getattr(mw_mgr, "middlewares", ())
        for mw in middlewares:
            if type(mw).__name__ == "RobotsTxtMiddleware":
                return getattr(mw, "_parsers", None)
        return None

    def process_request(self, request, spider=None):
        if request.meta.get("dont_obey_robotstxt") or request.meta.get("is_robotstxt_request"):
            return None

        parsed = urlparse(request.url)
        netloc = parsed.netloc
        if parsed.path == "/robots.txt":
            return None

        parsers = self._find_robotstxt_parsers()
        parser_failed = parsers is not None and netloc in parsers and parsers[netloc] is None
        if netloc in self._unavailable_hosts or parser_failed:
            self._inc_stat("oppsync/robotstxt_unavailable_count")
            self._inc_stat("oppsync/network_failure_count")
            logger.error(
                "Blocking %s because robots.txt permissions could not be established safely for %s.",
                request.url,
                netloc,
            )
            raise IgnoreRequest(
                f"Blocked {request.url}: robots.txt permissions unavailable for {netloc}"
            )
        return None

    def process_response(self, request, response, spider=None):
        parsed = urlparse(request.url)
        is_robots = bool(request.meta.get("is_robotstxt_request") or parsed.path == "/robots.txt")
        if is_robots and getattr(response, "status", 200) >= 500:
            self._unavailable_hosts.add(parsed.netloc)
            self._inc_stat("oppsync/robotstxt_unavailable_count")
            self._inc_stat("oppsync/network_failure_count")
            logger.error(
                "robots.txt returned HTTP %s for %s; failing closed.",
                response.status,
                parsed.netloc,
            )
            raise IgnoreRequest(
                f"robots.txt server error HTTP {response.status} for {parsed.netloc}"
            )
        return response

    def process_exception(self, request, exception, spider=None):
        parsed = urlparse(request.url)
        if request.meta.get("is_robotstxt_request") or parsed.path == "/robots.txt":
            self._unavailable_hosts.add(parsed.netloc)
            self._inc_stat("oppsync/robotstxt_unavailable_count")
            self._inc_stat("oppsync/network_failure_count")
        return None


class SsrfGuardMiddleware:
    """Scrapy downloader middleware enforcing async DNS SSRF validation, rebinding protection & redirect checks."""

    def __init__(self, crawler=None, resolver=None):
        self.crawler = crawler
        self._custom_resolver = resolver
        self._validated_host_ips: dict[str, set[str]] = {}

    @classmethod
    def from_crawler(cls, crawler):
        return cls(crawler=crawler)

    def _inc_stat(self, key: str) -> None:
        if self.crawler is not None and getattr(self.crawler, "stats", None) is not None:
            self.crawler.stats.inc_value(key)

    def _get_allowed_domains(self, spider=None) -> list[str] | None:
        active_spider = spider or (getattr(self.crawler, "spider", None) if self.crawler else None)
        return getattr(active_spider, "allowed_domains", None)

    def _dns_timeout(self) -> float:
        if self.crawler is not None and getattr(self.crawler, "settings", None) is not None:
            try:
                return float(self.crawler.settings.getfloat("DNS_TIMEOUT", 30.0))
            except Exception:
                return 30.0
        return 30.0

    def _prime_scrapy_ipv4_cache(self, host: str, ips: list[str]) -> None:
        if self.crawler is None:
            return
        try:
            if not self.crawler.settings.getbool("DNSCACHE_ENABLED", True):
                return
            resolver_path = str(self.crawler.settings.get("DNS_RESOLVER", ""))
            if "CachingThreadedResolver" not in resolver_path:
                return
            from scrapy.resolver import dnscache

            for ip_str in ips:
                ip_obj = ipaddress.ip_address(ip_str)
                if isinstance(ip_obj, ipaddress.IPv4Address):
                    if host not in dnscache:
                        dnscache[host] = ip_str
                    break
        except Exception:
            return

    async def _validate_target_async(self, url: str, allowed_domains: list[str] | None) -> list[str]:
        _, host, port, is_ip_literal = _check_url_syntax_and_allowlist(
            url, allowed_domains=allowed_domains
        )
        if is_ip_literal:
            return [host]

        if self._custom_resolver is not None:
            ips = resolve_host_addresses_sync(host, port=port, resolver=self._custom_resolver)
        else:
            ips = await _resolve_via_twisted_and_sync_fallback(
                host,
                port=port,
                timeout=self._dns_timeout(),
            )

        self._validated_host_ips[host] = set(ips)
        self._prime_scrapy_ipv4_cache(host, ips)
        return ips

    async def process_request(self, request, spider=None):
        allowed = self._get_allowed_domains(spider)
        try:
            await self._validate_target_async(request.url, allowed)
        except DnsResolutionError as exc:
            self._inc_stat("ssrf/dns_failure_count")
            self._inc_stat("oppsync/network_failure_count")
            logger.error("SSRF DNS guard failing closed for %s: %s", request.url, exc)
            if self.crawler is None:
                raise
            raise IgnoreRequest(str(exc)) from exc
        except ValueError as exc:
            self._inc_stat("ssrf/blocked_count")
            self._inc_stat("oppsync/network_failure_count")
            logger.warning("SSRF guard blocked request %s: %s", request.url, exc)
            if self.crawler is None:
                raise
            raise IgnoreRequest(str(exc)) from exc
        return None

    async def process_response(self, request, response, spider=None):
        allowed = self._get_allowed_domains(spider)
        host = (urlparse(request.url).hostname or "").lower().rstrip(".")

        connected_ip = getattr(response, "ip_address", None)
        if connected_ip is not None:
            connected_str = str(connected_ip).split("%")[0].strip()
            if is_private_ip_literal(connected_str):
                self._inc_stat("ssrf/dns_rebinding_blocked_count")
                self._inc_stat("oppsync/network_failure_count")
                raise IgnoreRequest(
                    f"Blocked private connected IP {connected_str} for {request.url}"
                )
            pinned = self._validated_host_ips.get(host)
            if pinned is not None and connected_str not in pinned:
                # Re-verify current DNS records so DNS rebinding cannot pivot to unverified targets
                try:
                    fresh_ips = await self._validate_target_async(request.url, allowed)
                except (DnsResolutionError, ValueError) as exc:
                    self._inc_stat("ssrf/dns_rebinding_blocked_count")
                    self._inc_stat("oppsync/network_failure_count")
                    raise IgnoreRequest(
                        f"Blocked unverified DNS rebinding target {connected_str} for {request.url}"
                    ) from exc
                if connected_str not in fresh_ips:
                    self._inc_stat("ssrf/dns_rebinding_blocked_count")
                    self._inc_stat("oppsync/network_failure_count")
                    raise IgnoreRequest(
                        f"Blocked unpinned IP transition {connected_str} for {request.url}"
                    )

        if response.status in (301, 302, 303, 307, 308):
            location = response.headers.get("Location")
            if location:
                loc_str = (
                    location.decode("utf-8", errors="ignore")
                    if isinstance(location, (bytes, bytearray))
                    else str(location)
                )
                target_url = response.urljoin(loc_str)
                try:
                    await self._validate_target_async(target_url, allowed)
                except (DnsResolutionError, ValueError) as exc:
                    self._inc_stat("ssrf/redirect_blocked_count")
                    self._inc_stat("oppsync/network_failure_count")
                    raise IgnoreRequest(str(exc)) from exc
        return response
