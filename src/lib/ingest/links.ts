import { LINK_RESOLVE, TRACKING_PARAMS } from "../../config/ingest.ts";

/**
 * Canonical form of an article URL for dedupe and publishing: https only,
 * lowercase host without "www.", no fragment, no tracking parameters, no AMP
 * suffix, no trailing slash. Returns null for anything that is not http(s).
 * strictQuery (newsletter links) drops the whole query unless the path needs it.
 */
export function canonicalizeUrl(raw: string, opts: { strictQuery?: boolean } = {}): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.protocol = "https:";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^amp\./, "");
  url.hash = "";
  url.username = "";
  url.password = "";
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.some((re) => re.test(key))) url.searchParams.delete(key);
  }
  let path = url.pathname.replace(/\/amp\/?$/i, "/").replace(/\.amp(\.html)?$/i, "");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  url.pathname = path;
  if (opts.strictQuery && path.split("/").filter(Boolean).length >= 2) url.search = "";
  url.searchParams.sort();
  return url.toString();
}

// Email click trackers (HubSpot, Mailchimp, SendGrid, Substack, Beehiiv, ESP subdomains).
// Their paths often embed a subscriber token, so a URL still on one is never publishable.
const TRACKER_HOST = /^(click|clicks|links?|lnk|trk|track(ing)?|t|r|l|e|em|go|url\d*|email|e?mail\d*|send|news(letter)?s?-?link)\.|(^|\.)(list-manage\.com|sendgrid\.net|hubspotlinks\.com|hs-sites\.com|mcsv\.net|mailchi\.mp|exacttarget\.com|rs6\.net|cmail\d+\.com|createsend\d*\.com)$/i;
const TRACKER_PATH = /\/(e3t|ls\/click|ss\/c|wf\/click|c\/[a-z0-9]{16,}|redirect\/|track\/click|f\/a\/)/i;

export function isTrackerUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return TRACKER_HOST.test(u.hostname) || TRACKER_PATH.test(u.pathname);
  } catch {
    return true;
  }
}

/** Target of an HTML or JavaScript redirect page, if the body is one. */
export function htmlRedirectTarget(html: string, base: string): string | null {
  const meta = html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'>\s]+)/i);
  // Interstitials (HubSpot "You're being redirected"): follow the plain fallback link a
  // reader without JavaScript would click. Browser check values are never faked.
  const fallback = html.match(/being redirected[\s\S]{0,600}?<a[^>]+href=["']([^"']+)["']/i);
  const js = html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']|location\.replace\(\s*["']([^"']+)["']/i);
  const target = meta?.[1] ?? fallback?.[1] ?? js?.[1] ?? js?.[2];
  if (!target) return null;
  try {
    return new URL(target.replace(/&amp;/g, "&"), base).toString();
  } catch {
    return null;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ResolvedLink {
  url: string | null;
  status: "resolved" | "unresolved" | "failed";
}

/**
 * Follows a newsletter link to the real article: GET with manual redirects
 * (trackers often answer HEAD with 200), plus meta refresh and JS redirect pages.
 * Never sends cookies. A URL that ends on a tracker is "unresolved" (not publishable).
 */
export async function resolveLink(raw: string, fetchImpl: FetchLike = fetch): Promise<ResolvedLink> {
  let current = raw;
  for (let hop = 0; hop <= LINK_RESOLVE.maxHops; hop++) {
    let res: Response;
    try {
      res = await fetchImpl(current, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(LINK_RESOLVE.timeoutMs),
        headers: { "User-Agent": "EnertoolBot/1.0 (+https://enertool.app)", Accept: "text/html" },
      });
    } catch {
      return { url: canonicalizeUrl(current, { strictQuery: true }), status: hop === 0 ? "failed" : "unresolved" };
    }
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      current = new URL(location, current).toString();
      continue;
    }
    if (isTrackerUrl(current) && (res.headers.get("content-type") ?? "").includes("html")) {
      const body = (await res.text()).slice(0, 20000);
      const next = htmlRedirectTarget(body, current);
      if (next && next !== current) {
        current = next;
        continue;
      }
    } else {
      await res.body?.cancel();
    }
    const url = canonicalizeUrl(current, { strictQuery: true });
    if (!url || isTrackerUrl(current)) return { url, status: "unresolved" };
    // A final page that refuses bots (401/403/429) keeps its URL; it is the article.
    return { url, status: res.status < 500 ? "resolved" : "unresolved" };
  }
  return { url: canonicalizeUrl(current, { strictQuery: true }), status: "unresolved" };
}
