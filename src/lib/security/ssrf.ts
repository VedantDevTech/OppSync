import dns from "node:dns/promises";
import net from "node:net";
import { AiError } from "@/lib/ai/errors";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "169.254.169.254",
]);

/**
 * Checks whether an IPv4 or IPv6 literal falls inside loopback, private,
 * link-local, carrier-grade NAT, or multicast ranges.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const cleanIp = ip.split("%")[0]?.toLowerCase() ?? "";
  if (!cleanIp) return true;

  if (cleanIp.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(cleanIp.slice(7));
  }

  if (net.isIPv4(cleanIp)) {
    const parts = cleanIp.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts as [number, number, number, number];
    if (a === 0) return true; // "this network"
    if (a === 10) return true; // RFC1918
    if (a === 127) return true; // Loopback
    if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(cleanIp)) {
    if (cleanIp === "::" || cleanIp === "::1") return true;
    if (cleanIp.startsWith("fc") || cleanIp.startsWith("fd")) return true; // ULA fc00::/7
    if (
      cleanIp.startsWith("fe8") ||
      cleanIp.startsWith("fe9") ||
      cleanIp.startsWith("fea") ||
      cleanIp.startsWith("feb")
    ) {
      return true; // fe80::/10 link-local
    }
    if (cleanIp.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

/**
 * Validates URL syntax, protocol allowlist (`http:`/`https:`), and blocks
 * unsafe hostnames or literal private IP addresses synchronously.
 */
export function validatePublicHttpUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AiError("SSRF_BLOCKED", "Invalid URL syntax.", 400);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AiError(
      "SSRF_BLOCKED",
      `Unsupported URL scheme "${parsed.protocol}". Only http and https are allowed.`,
      400
    );
  }

  if (parsed.username || parsed.password) {
    throw new AiError(
      "SSRF_BLOCKED",
      "Credentials inside URLs are not permitted.",
      400
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new AiError(
      "SSRF_BLOCKED",
      "Private, loopback, or metadata hostnames are blocked.",
      400
    );
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new AiError(
      "SSRF_BLOCKED",
      "Private or loopback IP addresses are blocked.",
      400
    );
  }

  return parsed;
}

/**
 * Resolves DNS for a public URL and rejects any host resolving to private,
 * loopback, link-local, or cloud-metadata IP space.
 */
export async function assertUrlSafeForServerFetch(rawUrl: string): Promise<URL> {
  const parsed = validatePublicHttpUrlSyntax(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (!net.isIP(host)) {
    let records: Array<{ address: string }> = [];
    try {
      records = await dns.lookup(host, { all: true });
    } catch {
      throw new AiError(
        "URL_INACCESSIBLE",
        `Could not resolve host "${host}".`,
        502
      );
    }

    if (!records || records.length === 0) {
      throw new AiError(
        "URL_INACCESSIBLE",
        `No DNS records found for "${host}".`,
        502
      );
    }

    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new AiError(
          "SSRF_BLOCKED",
          `Destination "${host}" resolves to a restricted network range.`,
          403
        );
      }
    }
  }

  return parsed;
}

export interface SafeFetchResult {
  finalUrl: string;
  statusCode: number;
  contentType: string;
  bodyText: string;
  redirectCount: number;
}

const MAX_REDIRECT_HOPS = 3;
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB cap

/**
 * Fetches a public web page with SSRF checks before every hop, manual
 * redirect verification, strict timeout, and response size cap.
 */
export async function safeFetchPublicWebPage(
  rawUrl: string,
  timeoutMs = 10_000
): Promise<SafeFetchResult> {
  let currentUrl = (await assertUrlSafeForServerFetch(rawUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "OppSync-Verifier/1.0 (+https://oppsync.app)",
          Accept:
            "text/html,application/xhtml+xml,application/json,text/plain;q=0.9",
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get("location")
      ) {
        if (hop === MAX_REDIRECT_HOPS) {
          throw new AiError(
            "URL_INACCESSIBLE",
            "Exceeded maximum HTTP redirect limit.",
            502
          );
        }
        const locationHeader = response.headers.get("location")!;
        const resolvedNext = new URL(locationHeader, currentUrl).toString();
        currentUrl = (await assertUrlSafeForServerFetch(resolvedNext)).toString();
        continue;
      }

      const contentType = response.headers.get("content-type") ?? "";
      const reader = response.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > MAX_BODY_BYTES) {
              chunks.push(value.slice(0, MAX_BODY_BYTES - (received - value.byteLength)));
              await reader.cancel();
              break;
            }
            chunks.push(value);
          }
        }
      }

      const combined = new Uint8Array(
        chunks.reduce((acc, c) => acc + c.byteLength, 0)
      );
      let offset = 0;
      for (const c of chunks) {
        combined.set(c, offset);
        offset += c.byteLength;
      }

      const bodyText = new TextDecoder("utf-8", { fatal: false }).decode(combined);
      return {
        finalUrl: currentUrl,
        statusCode: response.status,
        contentType,
        bodyText,
        redirectCount: hop,
      };
    } catch (err) {
      if (err instanceof AiError) throw err;
      throw new AiError(
        "URL_INACCESSIBLE",
        err instanceof Error && err.name === "AbortError"
          ? "Source website timed out before responding."
          : "Source website could not be reached.",
        502
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw new AiError("URL_INACCESSIBLE", "Failed to retrieve source page.", 502);
}

/**
 * Strips scripts/styles and collapses HTML into clean bounded plain text
 * suitable for untrusted LLM analysis without token bloat.
 */
export function extractReadableTextFromHtml(
  html: string,
  maxChars = 18_000
): { title: string | null; text: string; candidateLinks: string[] } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim() ?? null;

  const candidateLinks: string[] = [];
  const hrefRegex = /href=["'](https?:\/\/[^"'#\s]+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null && candidateLinks.length < 30) {
    const link = match[1];
    if (link && !candidateLinks.includes(link)) {
      candidateLinks.push(link);
    }
  }

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);

  return { title, text: stripped, candidateLinks };
}
