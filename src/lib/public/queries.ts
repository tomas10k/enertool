import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { TableCompany } from "@/lib/companies/table";
import type { DigestContent } from "@/lib/digest/types";
import { anonClient, TAGS } from "./client";

// Public reads. Each lists its columns explicitly: anon has column limited grants,
// so `select *` would fail. Errors are logged and surface as empty results.

export const COMPANY_COLUMNS =
  "slug, name, website, logo_path, category, what_they_do, how_it_works, pitchbook_industry, hq_location, country, valuation_usd_m, valuation_source, valuation_as_of, last_round_type, last_round_date, last_round_amount_usd, total_raised_usd";
export interface PublicCompany extends TableCompany {
  how_it_works: string | null;
  valuation_source: string | null;
  valuation_as_of: string | null;
  total_raised_usd: number | null;
}

export interface PublicDigest {
  kind: "daily" | "weekly";
  digest_date: string;
  markdown: string;
  content: DigestContent | null;
  word_count: number;
  published_at: string;
}

export interface PublicDigestListItem {
  kind: "daily" | "weekly";
  digest_date: string;
  word_count: number;
  published_at: string;
  /** The Today (or week) paragraph, for the list. */
  lede: string | null;
}

export interface PublicDeal {
  id: string;
  company: string;
  amount_usd: number | null;
  round: string | null;
  investors: string[];
  announced_on: string;
  source_name: string | null;
  source_url: string | null;
  kind: "funding" | "energy";
  sector: "energy" | "tech" | null;
  buyer: string | null;
  deal_type: string | null;
  mw: number | null;
  term_years: number | null;
  technology: string | null;
  /** Only approved companies come through (anon RLS), so a link here is always public. */
  company_ref: { slug: string; name: string; category: string; website: string | null; logo_path: string | null } | null;
}

export interface PublicSource {
  slug: string;
  name: string;
  homepage: string | null;
  kind: "rss" | "email";
  language: "en" | "es";
  default_region: string | null;
  is_podcast: boolean;
}

function orEmpty<T>(label: string, res: { data: T[] | null; error: { message: string } | null }): T[] {
  if (res.error) console.error(`[public] ${label} query failed:`, res.error.message);
  return res.data ?? [];
}

export async function getApprovedCompanies(): Promise<PublicCompany[]> {
  "use cache";
  cacheTag(TAGS.companies);
  cacheLife("hours");
  const res = await anonClient().from("companies").select(COMPANY_COLUMNS).order("name");
  return orEmpty("companies", res);
}

export async function getCompany(slug: string): Promise<PublicCompany | null> {
  "use cache";
  cacheTag(TAGS.companies);
  cacheLife("hours");
  const res = await anonClient().from("companies").select(COMPANY_COLUMNS).eq("slug", slug).maybeSingle();
  if (res.error) console.error("[public] company query failed:", res.error.message);
  return res.data;
}

export async function getDigests(limit = 30): Promise<PublicDigestListItem[]> {
  "use cache";
  cacheTag(TAGS.digests);
  cacheLife("hours");
  const res = await anonClient()
    .from("digests")
    .select("kind, digest_date, word_count, published_at, lede:content->>today")
    .order("digest_date", { ascending: false })
    .limit(limit);
  return orEmpty("digests", res);
}

export async function getDigest(date: string, kind: "daily" | "weekly" = "daily"): Promise<PublicDigest | null> {
  "use cache";
  cacheTag(TAGS.digests);
  cacheLife("hours");
  const res = await anonClient()
    .from("digests")
    .select("kind, digest_date, markdown, content, word_count, published_at")
    .eq("digest_date", date)
    .eq("kind", kind)
    .maybeSingle();
  if (res.error) console.error("[public] digest query failed:", res.error.message);
  return res.data;
}

export async function getDeals(limit = 100): Promise<PublicDeal[]> {
  "use cache";
  cacheTag(TAGS.deals);
  cacheLife("hours");
  const res = await anonClient()
    .from("deals")
    .select(
      "id, company, amount_usd, round, investors, announced_on, source_name, source_url, kind, sector, buyer, deal_type, mw, term_years, technology, company_ref:companies(slug, name, category, website, logo_path)",
    )
    .order("announced_on", { ascending: false })
    .limit(limit);
  // deals.company_id is many to one, so PostgREST embeds a single object (or null),
  // not the array the untyped client infers.
  return orEmpty("deals", res) as unknown as PublicDeal[];
}

export async function getSources(): Promise<PublicSource[]> {
  "use cache";
  cacheTag(TAGS.sources);
  cacheLife("days");
  const res = await anonClient()
    .from("sources")
    .select("slug, name, homepage, kind, language, default_region, is_podcast")
    .order("name");
  return orEmpty("sources", res);
}
