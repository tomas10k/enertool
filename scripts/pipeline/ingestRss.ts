import { rssLookbackHours } from "../../src/config/ingest.ts";
import { fetchFeed, filterFresh, type FeedSource } from "../../src/lib/ingest/rss.ts";
import { mapLimited } from "../../src/lib/limiter.ts";
import type { RunContext } from "./context.ts";
import type { Candidate } from "./store.ts";

/** Fetches every enabled feed in parallel (bounded); one broken feed never sinks the run. */
export async function ingestRss(ctx: RunContext): Promise<Candidate[]> {
  const { data } = await ctx.db.from("sources").select("id, slug, name, url, language").eq("kind", "rss").eq("enabled", true);
  const feeds = (data ?? []) as (FeedSource & { slug: string })[];

  const results = await mapLimited(feeds, (f) => fetchFeed(f), { concurrency: 8 });
  const hours = rssLookbackHours(ctx.now.weekday);
  const perFeed: Candidate[][] = [];

  results.forEach((r, i) => {
    const feed = feeds[i]!;
    if (!r.ok || r.value.error) {
      ctx.stats.rss.errors[feed.slug] = r.ok ? r.value.error! : String(r.error);
      ctx.stats.rss.feeds[feed.slug] = 0;
      return;
    }
    // Feed posts marked as sponsored are ads, not news.
    const fresh = filterFresh(r.value.items, hours).filter((it) => !SPONSORED.test(it.title));
    ctx.stats.rss.feeds[feed.slug] = fresh.length;
    perFeed.push(
      fresh.map((it) => ({
        sourceId: it.sourceId,
        sourceKind: "rss" as const,
        rawMessageId: null,
        title: it.title,
        url: it.url,
        excerpt: it.excerpt,
        publishedAt: it.publishedAt,
        language: it.language,
      })),
    );
  });
  // Round robin across feeds, so a limited run (staged rollout) samples every source.
  const candidates: Candidate[] = [];
  for (let i = 0; perFeed.some((f) => i < f.length); i++) perFeed.forEach((f) => f[i] && candidates.push(f[i]!));
  return ctx.limit ? candidates.slice(0, ctx.limit) : candidates;
}

const SPONSORED = /^(sponsored|advertisement|partner content|paid post)\b/i;
