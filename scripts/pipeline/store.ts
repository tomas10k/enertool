import { LINK_RESOLVE } from "../../src/config/ingest.ts";
import { canonicalizeUrl, resolveLink } from "../../src/lib/ingest/links.ts";
import { contentHash } from "../../src/lib/ingest/text.ts";
import { mapLimited } from "../../src/lib/limiter.ts";
import type { RunContext } from "./context.ts";

export interface Candidate {
  sourceId: string;
  sourceKind: "rss" | "email";
  rawMessageId: string | null;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null;
  language: "en" | "es";
}

/**
 * Resolves links (newsletter tracking redirects; feeds are canonicalized only),
 * drops duplicates by canonical URL and content hash (within the batch and
 * against the database), and inserts the rest into items.
 */
export async function storeCandidates(ctx: RunContext, candidates: Candidate[]): Promise<number> {
  ctx.stats.store.candidates += candidates.length;
  if (!candidates.length) return 0;

  const resolved = await mapLimited(
    candidates,
    async (c) => {
      if (c.sourceKind === "rss") return { url: canonicalizeUrl(c.url), status: "resolved" as const };
      return resolveLink(c.url);
    },
    { concurrency: LINK_RESOLVE.concurrency },
  );

  const rows = candidates.flatMap((c, i) => {
    const r = resolved[i]!;
    const link = r.ok ? r.value : { url: canonicalizeUrl(c.url), status: "failed" as const };
    if (link.status === "unresolved") ctx.stats.store.unresolved++;
    if (link.status === "failed") ctx.stats.store.failedLinks++;
    return [
      {
        source_id: c.sourceId,
        raw_message_id: c.rawMessageId,
        run_id: ctx.runId,
        canonical_url: link.status === "resolved" ? link.url : null,
        title: c.title,
        excerpt: c.excerpt,
        language: c.language,
        published_at: c.publishedAt ? new Date(c.publishedAt).toISOString() : null,
        content_hash: contentHash(c.title, c.excerpt),
        link_status: link.status,
        source_kind: c.sourceKind,
      },
    ];
  });

  // Dedupe within this batch.
  const seen = new Set<string>();
  const unique = rows.filter((r) => {
    const keys = [r.content_hash, r.canonical_url].filter(Boolean) as string[];
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });

  // Dedupe against the database (chunked IN queries).
  const existing = new Set<string>();
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const urls = chunk.map((r) => r.canonical_url).filter(Boolean) as string[];
    const [byUrl, byHash] = await Promise.all([
      urls.length ? ctx.db.from("items").select("canonical_url").in("canonical_url", urls) : Promise.resolve({ data: [] }),
      ctx.db.from("items").select("content_hash").in("content_hash", chunk.map((r) => r.content_hash)),
    ]);
    (byUrl.data ?? []).forEach((r: { canonical_url: string }) => existing.add(r.canonical_url));
    (byHash.data ?? []).forEach((r: { content_hash: string }) => existing.add(r.content_hash));
  }
  const fresh = unique.filter((r) => !existing.has(r.content_hash) && !(r.canonical_url && existing.has(r.canonical_url)));
  ctx.stats.store.duplicates += rows.length - fresh.length;

  // Insert; a race on a unique index falls back to row by row so one clash can't drop the batch.
  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 200) {
    const chunk = fresh.slice(i, i + 200);
    const { error } = await ctx.db.from("items").insert(chunk);
    if (!error) {
      inserted += chunk.length;
      continue;
    }
    for (const row of chunk) {
      const res = await ctx.db.from("items").insert(row);
      if (!res.error) inserted++;
      else if (res.error.code === "23505") ctx.stats.store.duplicates++;
      else throw new Error(`Insert item failed: ${res.error.message}`);
    }
  }
  ctx.stats.store.inserted += inserted;
  return inserted;
}
