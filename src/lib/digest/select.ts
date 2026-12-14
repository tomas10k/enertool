import { publisherOf } from "./publisher.ts";
import type { Candidate, WriterSection } from "./types.ts";

// Stage 3a Select (code): rank labeled stories and build a shortlist per section.
// The shortlist is what the writer chooses from, not what the digest shows.

// Wide on purpose: the writer must see every outlet's version of a story to spot the ones
// many outlets carry (a verdict, a disaster) even when each scores low on its own.
export const SHORTLIST_CAP: Record<WriterSection, number> = {
  energy: 50,
  tech: 60,
  macro: 30,
  deals_people: 25,
  mexico: 30,
  spain_europe: 30,
  wildcard: 40,
};

/**
 * The dial for "collectively exhaustive": a story the brief must show (or account for)
 * when Jev rates it this relevant, or when this many outlets carried it.
 */
export const MUST_COVER = { relevance: 0.5, outlets: 3 };

/**
 * Prolific trade outlets capped per day (Tomas, 2026-11-25): their most relevant stories
 * only, deals first (funding probability 0.5 or more), then by score.
 */
export const PUBLISHER_DAILY_CAP: Record<string, number> = { "Data Center Dynamics": 3 };

export function capPublishers<T extends { url: string; source: string; sourceKind: "rss" | "email"; pFunding: number; score: number }>(rows: T[], caps = PUBLISHER_DAILY_CAP): T[] {
  const keep = new Set<T>();
  for (const [name, cap] of Object.entries(caps)) {
    rows
      .filter((r) => publisherOf(r.url, r.source, r.sourceKind).name === name)
      .sort((a, b) => Number(b.pFunding >= 0.5) - Number(a.pFunding >= 0.5) || b.score - a.score)
      .slice(0, cap)
      .forEach((r) => keep.add(r));
  }
  return rows.filter((r) => keep.has(r) || !(publisherOf(r.url, r.source, r.sourceKind).name in caps));
}

export interface RawCandidate {
  itemId: string;
  section: string;
  title: string;
  excerpt: string | null;
  source: string;
  sourceKind: "rss" | "email";
  region: string | null;
  language: "en" | "es";
  url: string;
  relevance: number;
  pFunding: number;
}

/** Hours of news a digest covers: Monday includes the weekend. */
export function lookbackHours(ptWeekday: number): number {
  return ptWeekday === 1 ? 72 : 30;
}

/** Spanish stories belong in México or España y Europa, by their source's region. */
export function placeSection(c: RawCandidate): WriterSection | null {
  if (c.section === "skip") return null;
  if (c.language === "es") {
    if (c.section === "mexico" || /mexic|méxico/i.test(c.region ?? "")) return "mexico";
    if (c.section === "spain_europe" || /spain|españa|europe/i.test(c.region ?? "")) return "spain_europe";
  }
  return (["energy", "macro", "tech", "deals_people", "mexico", "spain_europe", "wildcard"] as const).find((s) => s === c.section) ?? null;
}

/**
 * Companies whose name appears as a whole word (case sensitive) in the text. A one word
 * name right after another capitalized word is a person or a different name
 * ("Hayden Field" is a reporter, not the company Field), so it does not count.
 */
export function findCompanies(text: string, companies: { slug: string; name: string }[]): { slug: string; name: string }[] {
  return companies.filter((co) => {
    if (co.name.length < 4) return false;
    const escaped = co.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const notAfterName = /\s/.test(co.name) ? "" : "(?<!\\p{Lu}[\\p{L}.'’]*\\s)";
    return new RegExp(`(^|[^\\p{L}\\p{N}])${notAfterName}${escaped}($|[^\\p{L}\\p{N}])`, "u").test(text);
  });
}

function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 3));
}

/** Jaccard overlap of title words: near duplicates from different outlets. */
export function similarTitles(a: string, b: string): boolean {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return false;
  let inter = 0;
  ta.forEach((t) => tb.has(t) && inter++);
  return inter / (ta.size + tb.size - inter) >= 0.5;
}

export function shortlist(raw: RawCandidate[], companies: { slug: string; name: string }[], watchlist: string[] = []): Candidate[] {
  const watch = watchlist.map((w) => w.toLowerCase()).filter(Boolean);
  const scored = raw.flatMap((c) => {
    const section = placeSection(c);
    if (!section) return [];
    const text = `${c.title} ${c.excerpt ?? ""}`;
    const found = findCompanies(text, companies);
    const watched = watch.some((w) => text.toLowerCase().includes(w));
    const score = c.relevance + (found.length ? 0.15 : 0) + (watched ? 0.1 : 0) + (c.sourceKind === "email" ? 0.1 : 0);
    return [{ ...c, section, companies: found, score, outlets: new Set([publisherOf(c.url, c.source, c.sourceKind).name]) }];
  });

  // Near duplicates across sections (same event, different outlets): keep the best scored
  // one and count the outlets that carried it.
  const global: typeof scored = [];
  for (const c of [...scored].sort((a, b) => b.score - a.score)) {
    const kept = global.find((g) => similarTitles(g.title, c.title));
    if (kept) c.outlets.forEach((o) => kept.outlets.add(o));
    else global.push(c);
  }
  scored.splice(0, scored.length, ...capPublishers(global));

  const out: Candidate[] = [];
  let n = 1;
  for (const section of Object.keys(SHORTLIST_CAP) as WriterSection[]) {
    const kept: typeof scored = [];
    for (const c of scored.filter((x) => x.section === section).sort((a, b) => b.score - a.score)) {
      const same = kept.find((k) => similarTitles(k.title, c.title));
      if (same) {
        c.outlets.forEach((o) => same.outlets.add(o));
        continue;
      }
      kept.push(c);
      if (kept.length >= SHORTLIST_CAP[section]) break;
    }
    for (const c of kept) {
      const mustCover = c.relevance >= MUST_COVER.relevance || c.outlets.size >= MUST_COVER.outlets;
      out.push({
        n: n++,
        itemId: c.itemId,
        section,
        title: c.title,
        // Optional candidates get a short excerpt: enough to judge, cheaper to send.
        excerpt: (c.excerpt ?? "").slice(0, mustCover ? 500 : 160),
        // Credit the original publisher (a newsletter citing the WSJ shows as the WSJ).
        source: publisherOf(c.url, c.source, c.sourceKind).name,
        sourceKind: c.sourceKind,
        region: c.region,
        language: c.language,
        url: c.url,
        relevance: c.relevance,
        score: Math.round(c.score * 100) / 100,
        pFunding: c.pFunding,
        companies: c.companies,
        outlets: c.outlets.size,
        mustCover,
      });
    }
  }
  return out;
}

/** FX moves of 1% or more in a day (spec: flag MXN or EUR moves over about 1%). */
export function fxFlags(rows: { slug: string; label: string; value: number | null; change_value: number | null; as_of: string | null }[]): string[] {
  return rows
    .filter((r) => (r.slug === "usd_mxn" || r.slug === "eur_usd") && r.value !== null && r.change_value !== null && Math.abs(Number(r.change_value)) >= 1)
    .map((r) => `${r.label} ${Number(r.value).toFixed(4)}, ${Number(r.change_value) > 0 ? "up" : "down"} ${Math.abs(Number(r.change_value)).toFixed(2)}% on the day (as of ${r.as_of})`);
}
