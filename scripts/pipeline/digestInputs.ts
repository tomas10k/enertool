import type { SupabaseClient } from "@supabase/supabase-js";
import { lookbackHours, type RawCandidate } from "../../src/lib/digest/select.ts";
import type { Episode } from "../../src/lib/digest/types.ts";

// Loads what the digest needs from the database: labeled stories in the window,
// tracked companies, settings, podcast episodes and FX rows.

/** `asOf` rebuilds a past day from what its run saw (default: now); `from` overrides the lookback (Sunday: since Friday's brief). */
export async function loadRawCandidates(db: SupabaseClient, ptWeekday: number, asOf = new Date(), from?: Date): Promise<RawCandidate[]> {
  const since = (from ?? new Date(asOf.getTime() - lookbackHours(ptWeekday) * 3600 * 1000)).toISOString();
  const { data, error } = await db
    .from("item_labels")
    .select("section, relevance, p_funding_round, items!inner(id, title, excerpt, canonical_url, language, source_kind, created_at, link_status, sources(name, default_region, is_podcast))")
    .gte("items.created_at", since)
    .lte("items.created_at", asOf.toISOString())
    .eq("items.link_status", "resolved")
    .limit(3000);
  if (error) throw new Error(`candidates: ${error.message}`);
  type Row = {
    section: string;
    relevance: number;
    p_funding_round: number;
    items: { id: string; title: string; excerpt: string | null; canonical_url: string | null; language: "en" | "es"; source_kind: "rss" | "email"; sources: { name: string; default_region: string | null; is_podcast: boolean } | null };
  };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.items.canonical_url && !r.items.sources?.is_podcast)
    .map((r) => ({
      itemId: r.items.id,
      section: r.section,
      title: r.items.title,
      excerpt: r.items.excerpt,
      source: r.items.sources?.name ?? "Source",
      sourceKind: r.items.source_kind,
      region: r.items.sources?.default_region ?? null,
      language: r.items.language,
      url: r.items.canonical_url!,
      relevance: Number(r.relevance),
      pFunding: Number(r.p_funding_round),
    }));
}

/** Recent podcast episodes, minus those an earlier brief already offered; fresh ones flagged. */
export async function loadEpisodes(db: SupabaseClient, today: string, asOf = new Date()): Promise<Episode[]> {
  const since = new Date(asOf.getTime() - 30 * 3600 * 1000).toISOString();
  const weekAgo = new Date(asOf.getTime() - 7 * 86400 * 1000).toISOString().slice(0, 10);
  const [{ data }, { data: earlier }] = await Promise.all([
    db
      .from("items")
      .select("title, canonical_url, published_at, sources!inner(name, is_podcast)")
      .eq("sources.is_podcast", true)
      .gte("created_at", since)
      .lte("created_at", asOf.toISOString())
      .not("canonical_url", "is", null)
      .limit(30),
    db.from("digests").select("content").eq("kind", "daily").gte("digest_date", weekAgo).lt("digest_date", today),
  ]);
  const offered = new Set(((earlier ?? []) as { content: { listen?: { url: string }[] } }[]).flatMap((d) => (d.content.listen ?? []).map((l) => l.url)));
  const freshSince = asOf.getTime() - 24 * 3600 * 1000;
  type Row = { title: string; canonical_url: string; published_at: string | null; sources: { name: string } };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => !offered.has(r.canonical_url))
    .map((r, i) => ({ n: i + 1, title: r.title, show: r.sources.name, url: r.canonical_url, fresh: Boolean(r.published_at && Date.parse(r.published_at) >= freshSince) }));
}

export async function loadDigestSettings(db: SupabaseClient) {
  const { data } = await db.from("settings").select("user_id, reader_profile, word_budgets, watchlist, hyphen_allowlist, digest_recipient").limit(1).single();
  if (!data) throw new Error("No settings row. Run npm run setup:owner.");
  return data as {
    user_id: string;
    reader_profile: Record<string, unknown>;
    word_budgets: Record<string, number>;
    watchlist: string[];
    hyphen_allowlist: string[];
    digest_recipient: string;
  };
}

export async function loadTrackedCompanies(db: SupabaseClient): Promise<{ slug: string; name: string }[]> {
  const { data } = await db.from("companies").select("slug, name").eq("status", "approved");
  return data ?? [];
}

export async function loadFxRows(db: SupabaseClient) {
  const { data } = await db.from("indicators").select("slug, label, value, change_value, as_of").in("slug", ["usd_mxn", "eur_usd"]);
  return (data ?? []) as { slug: string; label: string; value: number | null; change_value: number | null; as_of: string | null }[];
}
