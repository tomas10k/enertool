import { coreName, normalizeName } from "../companies/match.ts";
import { publisherOf } from "../digest/publisher.ts";

// Phase 3: deals from the news (pure, tested). Two kinds, per Tomas's purpose
// (growth stage employers for strategy roles, and who is securing power):
//   funding: rounds of $100M or more in energy or tech;
//   energy:  hyperscalers and infrastructure developers securing power (PPAs,
//            offtakes, equity stakes, investments, joint developments).

export const MIN_ROUND_USD = 100_000_000;
export const DEDUPE_DAYS = 14;

export interface Extraction {
  item_id: string;
  kind: "funding_round" | "energy_deal" | "other" | null;
  company: string | null;
  amount_usd: number | null;
  round: string | null;
  investors: string[];
  buyer: string | null;
  buyer_is_hyperscaler_or_infra: boolean | null;
  deal_type: string | null;
  mw: number | null;
  term_years: number | null;
  technology: string | null;
  sector: "energy" | "tech" | "other" | null;
}

export interface NewsItem {
  url: string;
  sourceName: string;
  sourceKind: "rss" | "email";
  date: string; // PT date YYYY-MM-DD
}

export interface DealRow {
  kind: "funding" | "energy";
  sector: "energy" | "tech" | null;
  company: string;
  amount_usd: number | null;
  round: string | null;
  investors: string[];
  buyer: string | null;
  deal_type: string | null;
  mw: number | null;
  term_years: number | null;
  technology: string | null;
  announced_on: string;
  source_name: string;
  source_url: string;
  item_id: string;
  /** For dedupe only: newsletters (DealBook, Axios) win over feeds. */
  fromNewsletter: boolean;
}

const same = (a: string | null, b: string | null) => Boolean(a && b && coreName(a) === coreName(b));

/** The deal to publish from one extraction, or null when it is out of scope or unclear. */
export function dealFromExtraction(x: Extraction, item: NewsItem): DealRow | null {
  const company = x.company?.trim();
  if (!company) return null;
  const pub = publisherOf(item.url, item.sourceName, item.sourceKind);
  if (same(company, pub.name)) return null;
  const base = {
    company,
    amount_usd: x.amount_usd && x.amount_usd > 0 ? x.amount_usd : null,
    investors: (x.investors ?? []).filter((i) => i && !same(i, company)).slice(0, 6),
    term_years: x.term_years && x.term_years > 0 ? x.term_years : null,
    technology: x.technology?.trim() || null,
    announced_on: item.date,
    source_name: pub.name,
    source_url: item.url,
    item_id: x.item_id,
    fromNewsletter: item.sourceKind === "email",
  };

  if (x.kind === "funding_round") {
    if (!base.amount_usd || base.amount_usd < MIN_ROUND_USD) return null;
    if (x.sector !== "energy" && x.sector !== "tech") return null;
    if (x.investors.some((i) => same(i, company))) return null; // the "company" is really an investor
    return { ...base, kind: "funding", sector: x.sector, round: x.round?.trim() || null, buyer: null, deal_type: null, mw: null };
  }

  if (x.kind === "energy_deal") {
    const buyer = x.buyer?.trim();
    if (!x.buyer_is_hyperscaler_or_infra || !buyer || same(buyer, company)) return null;
    const mw = x.mw && x.mw > 0 ? x.mw : null;
    const stake = /stake|invest|equity|joint|backing/i.test(x.deal_type ?? "");
    if (!mw && !base.amount_usd && !stake) return null;
    return { ...base, kind: "energy", sector: "energy", round: null, buyer, deal_type: x.deal_type?.trim() || null, mw };
  }
  return null;
}

function daysBetween(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;
}

/** Same deal reported by several outlets: same kind and company, and the same amount, MW, round or buyer, within 14 days. */
export function sameDeal(a: DealRow, b: DealRow): boolean {
  const sameCompany = normalizeName(a.company) === normalizeName(b.company) || coreName(a.company) === coreName(b.company);
  if (a.kind !== b.kind || !sameCompany) return false;
  if (daysBetween(a.announced_on, b.announced_on) > DEDUPE_DAYS) return false;
  const amount = a.amount_usd && b.amount_usd && Math.abs(a.amount_usd - b.amount_usd) / Math.max(a.amount_usd, b.amount_usd) < 0.05;
  const mw = a.mw && b.mw && a.mw === b.mw;
  const round = a.round && b.round && a.round.toLowerCase() === b.round.toLowerCase();
  const buyer = a.kind === "energy" && same(a.buyer, b.buyer);
  return Boolean(amount || mw || round || buyer);
}

/** One row per deal: newsletter reports first, then the earliest. */
export function dedupeDeals(rows: DealRow[]): DealRow[] {
  const ordered = [...rows].sort((a, b) => Number(b.fromNewsletter) - Number(a.fromNewsletter) || a.announced_on.localeCompare(b.announced_on));
  const kept: DealRow[] = [];
  for (const r of ordered) if (!kept.some((k) => sameDeal(k, r))) kept.push(r);
  return kept;
}

/** Tracker update for a matched company: only when the round is newer. Valuation and total raised are never touched. */
export function lastRoundPatch(company: { last_round_date: string | null }, deal: DealRow) {
  if (deal.kind !== "funding") return null;
  if (company.last_round_date && company.last_round_date >= deal.announced_on) return null;
  return { last_round_type: deal.round ?? "Funding round", last_round_date: deal.announced_on, last_round_amount_usd: deal.amount_usd };
}
