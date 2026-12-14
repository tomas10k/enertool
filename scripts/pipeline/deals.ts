import type { SupabaseClient } from "@supabase/supabase-js";
import { matchCompany } from "../../src/lib/companies/match.ts";
import { dealFromExtraction, dedupeDeals, lastRoundPatch, sameDeal, type DealRow, type Extraction } from "../../src/lib/deals/fromNews.ts";
import { ptDate } from "../../src/lib/admin/health.ts";
import { EXTRACT_PROMPT_VERSION } from "./extract.ts";

// Stage: publish deals from the news to the Deals tab (growth rounds of $100M+ and
// energy deals by hyperscalers and infrastructure developers), link tracked
// companies and update their last round. Pure rules live in src/lib/deals/fromNews.ts.

type Row = Extraction & {
  items: { canonical_url: string | null; published_at: string | null; created_at: string; source_kind: "rss" | "email"; sources: { name: string } | null };
};

async function candidateDeals(db: SupabaseClient, sinceDays: number): Promise<DealRow[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const { data, error } = await db
    .from("item_extractions")
    .select("item_id, kind, company, amount_usd, round, investors, buyer, buyer_is_hyperscaler_or_infra, deal_type, mw, term_years, technology, sector, items!inner(canonical_url, published_at, created_at, source_kind, sources(name))")
    .eq("prompt_version", EXTRACT_PROMPT_VERSION)
    .in("kind", ["funding_round", "energy_deal"])
    .gte("created_at", since)
    .limit(2000);
  if (error) throw new Error(`deal extractions: ${error.message}`);
  return ((data ?? []) as unknown as Row[]).flatMap((x) => {
    if (!x.items.canonical_url) return [];
    const d = dealFromExtraction(
      { ...x, amount_usd: x.amount_usd === null ? null : Number(x.amount_usd), mw: x.mw === null ? null : Number(x.mw), term_years: x.term_years === null ? null : Number(x.term_years) },
      { url: x.items.canonical_url, sourceName: x.items.sources?.name ?? "Source", sourceKind: x.items.source_kind, date: ptDate(x.items.published_at ?? x.items.created_at) },
    );
    return d ? [d] : [];
  });
}

/** Publishes new deals from the last `sinceDays` of extractions. Returns what it inserted. */
export async function publishDeals(db: SupabaseClient, opts: { sinceDays: number; dryRun?: boolean }): Promise<{ inserted: DealRow[]; lastRounds: number }> {
  const fresh = dedupeDeals(await candidateDeals(db, opts.sinceDays));
  if (!fresh.length) return { inserted: [], lastRounds: 0 };

  // Already published (any source, including hand entered deals) within the dedupe window.
  const windowStart = new Date(Date.now() - (opts.sinceDays + 30) * 86_400_000).toISOString().slice(0, 10);
  const { data: existing } = await db.from("deals").select("kind, sector, company, amount_usd, round, buyer, mw, announced_on").gte("announced_on", windowStart);
  const known = ((existing ?? []) as unknown as DealRow[]).map((d) => ({ ...d, amount_usd: d.amount_usd === null ? null : Number(d.amount_usd), mw: d.mw === null ? null : Number(d.mw) }));
  const toInsert = fresh.filter((d) => !known.some((k) => sameDeal(k, d)));

  const { data: companies } = await db.from("companies").select("id, name, status, last_round_date").eq("status", "approved");
  const tracked = (companies ?? []) as { id: string; name: string; status: string; last_round_date: string | null }[];
  if (opts.dryRun) {
    for (const d of toInsert) console.log(`[deals] would add ${d.kind} ${d.sector} ${d.company}${d.buyer ? ` with ${d.buyer}` : ""} ${d.amount_usd ?? ""} ${d.mw ? `${d.mw} MW` : ""} (${d.source_name}) ${matchCompany(d.company, tracked) ? "· tracked" : ""}`);
    return { inserted: toInsert, lastRounds: 0 };
  }

  let lastRounds = 0;
  for (const d of toInsert) {
    const company = matchCompany(d.company, tracked);
    const row: Record<string, unknown> = { ...d, company_id: company?.id ?? null, hidden: false };
    delete row.fromNewsletter; // dedupe only, not a column
    // The (item_id, company) unique index is partial, so ON CONFLICT can't target it: insert and skip duplicates.
    const { error } = await db.from("deals").insert(row);
    if (error?.code === "23505") continue;
    if (error) throw new Error(`insert deal: ${error.message}`);
    const patch = company ? lastRoundPatch(company, d) : null;
    if (company && patch) {
      await db.from("companies").update(patch).eq("id", company.id);
      company.last_round_date = patch.last_round_date;
      lastRounds++;
    }
  }
  return { inserted: toInsert, lastRounds };
}
