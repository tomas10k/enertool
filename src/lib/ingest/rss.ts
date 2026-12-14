import Parser from "rss-parser";
import { cleanText, truncate } from "./text.ts";

// Port of the old server/lib/rssFetcher.js. Feeds now come from the sources
// table (enabled rss rows) instead of a constant list.

export interface FeedSource {
  id: string;
  name: string;
  url: string;
  language: "en" | "es";
}

export interface FeedItem {
  sourceId: string;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null;
  language: "en" | "es";
}

const parser = new Parser({
  timeout: 15000,
  headers: { "User-Agent": "EnertoolBot/1.0 (+https://enertool.app)" },
});

export interface FeedResult {
  source: FeedSource;
  items: FeedItem[];
  error: string | null;
}

/** One feed. Failures are reported, not thrown, so one broken feed doesn't sink the run. */
export async function fetchFeed(source: FeedSource): Promise<FeedResult> {
  try {
    const feed = await parser.parseURL(source.url);
    const raw = feed.items ?? [];
    return { source, items: mapFeedItems(source, raw), error: null };
  } catch (err) {
    return {
      source,
      items: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

type RawItem = {
  title?: string;
  link?: string;
  guid?: string;
  enclosure?: { url?: string };
  contentSnippet?: string;
  summary?: string;
  content?: string;
  isoDate?: string;
  pubDate?: string;
};

/**
 * Feed items to pipeline items. Podcasts often have no <link>, or give every episode
 * the same show page link (which dedupe would collapse): then the episode's URL guid
 * or audio enclosure is used instead.
 */
export function mapFeedItems(source: FeedSource, raw: RawItem[]): FeedItem[] {
  const linkCount = new Map<string, number>();
  for (const it of raw)
    if (it.link) linkCount.set(it.link, (linkCount.get(it.link) ?? 0) + 1);
  const own = (it: RawItem) =>
    (/^https?:\/\//.test(it.guid ?? "") ? it.guid : undefined) ??
    it.enclosure?.url;
  return raw
    .map((item) => ({
      sourceId: source.id,
      title: cleanText(item.title ?? ""),
      url: (
        (item.link && (linkCount.get(item.link)! < 2 || !own(item))
          ? item.link
          : own(item)) ?? ""
      ).trim(),
      excerpt: truncate(
        cleanText(item.contentSnippet ?? item.summary ?? item.content ?? ""),
        600,
      ),
      publishedAt: item.isoDate ?? item.pubDate ?? null,
      language: source.language,
    }))
    .filter((it) => it.title && /^https?:\/\//.test(it.url));
}

/**
 * Keeps items published within the last `hours`. Items without a date are kept
 * (better to surface than to miss); dedupe catches repeats on later days.
 */
export function filterFresh<T extends { publishedAt: string | null }>(
  items: T[],
  hours: number,
  now = Date.now(),
): T[] {
  const cutoff = now - hours * 3600 * 1000;
  return items.filter((it) => {
    if (!it.publishedAt) return true;
    const t = new Date(it.publishedAt).getTime();
    return Number.isFinite(t) && t >= cutoff;
  });
}
