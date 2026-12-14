import type { DealRow } from "../deals/fromNews.ts";
import { matchCompany, normalizeName } from "./match.ts";

// Stage 6 Propose (pure): which untracked companies from today's deals get a draft
// card. Growth rounds ($100M+) and energy deal counterparties; energy first.

export const MAX_PROPOSALS_PER_DAY = 5;

export interface Proposal {
  name: string;
  reason: string;
  itemId: string;
  sector: "energy" | "tech";
  sourceUrl: string;
}

function usd(n: number): string {
  return n >= 1e9 ? `$${(n / 1e9).toFixed(n % 1e9 ? 1 : 0)}B` : `$${Math.round(n / 1e6)}M`;
}

export function proposalReason(d: DealRow): string {
  if (d.kind === "funding") {
    return [d.round ?? "Funding round", d.amount_usd ? usd(d.amount_usd) : null, d.investors[0] ? `led by ${d.investors[0]}` : null].filter(Boolean).join(", ");
  }
  return [`${d.buyer} ${d.deal_type ?? "deal"}`, d.mw ? `${d.mw} MW` : null, d.amount_usd ? usd(d.amount_usd) : null].filter(Boolean).join(", ");
}

/** Untracked companies (under any status, so rejected ones never return), energy first, then by size. */
export function proposalsFromDeals(deals: DealRow[], known: { name: string }[], cap = MAX_PROPOSALS_PER_DAY): Proposal[] {
  const size = (d: DealRow) => d.amount_usd ?? (d.mw ?? 0) * 1e6;
  const ordered = [...deals].sort((a, b) => Number(b.sector === "energy") - Number(a.sector === "energy") || size(b) - size(a));
  const out: Proposal[] = [];
  const seen = new Set<string>();
  for (const d of ordered) {
    const key = normalizeName(d.company);
    if (seen.has(key) || matchCompany(d.company, known)) continue;
    seen.add(key);
    out.push({ name: d.company, reason: proposalReason(d), itemId: d.item_id, sector: d.sector ?? "energy", sourceUrl: d.source_url });
    if (out.length >= cap) break;
  }
  return out;
}
