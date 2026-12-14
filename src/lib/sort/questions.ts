import { choice, noul, score } from "@typesafe-ai/sdk";

// Stage 2 Sort: typed Jev judgments only, never text (spec section 3).
// These questions are constants. Story text from newsletters and feeds goes ONLY
// into `state` (see buildSortState), so hostile text can never change them.
// Bump SORT_PROMPT_VERSION whenever a question or criterion changes.

export const SORT_PROMPT_VERSION = "sort-v2";

export const SORT_SECTIONS = ["energy", "macro", "tech", "deals_people", "mexico", "spain_europe", "wildcard", "skip"] as const;
export type SortSection = (typeof SORT_SECTIONS)[number];

export const SORT_QUESTIONS = {
  section: choice(
    "Which section of the reader's daily brief does `story` belong in? Judge by what the story is mainly about.",
    {
      energy: "Energy companies, capital, technology, projects, power purchase agreements, grids, utilities, or anything that changes how energy is built, sold or regulated.",
      macro: "Central banks (Fed, Banxico, ECB), inflation, growth, currencies, rates, or politics that moves markets.",
      tech: "Hyperscalers, AI infrastructure, chips, data centers, or major technology companies and products.",
      deals_people: "Fund closes, startup funding rounds, acquisitions, or executive moves at relevant companies.",
      mexico: "News mainly about Mexico's economy, energy sector or markets.",
      spain_europe: "News mainly about Spain or the European Union, including European energy.",
      wildcard: "Important general news (a major world or US event, a disaster, a court ruling, politics with broad impact), or a notable story relevant to the reader, that fits none of the sections above.",
      skip: "Not relevant to the reader: lifestyle, sports, entertainment, promotions, housekeeping, or no real news.",
    },
  ),
  relevance: score("How valuable is `story` for `reader`, given the reader's interests?", [
    "Irrelevant to the reader's interests.",
    "Tangential; mildly interesting at best.",
    "Relevant background, but not important today.",
    "Clearly relevant news the reader should know.",
    "Major news in the reader's core interests that the reader must not miss.",
  ]),
  funding_round: noul("Does `story` report a company raising money (a funding round, debt or equity financing, or a fund close)?"),
  series_a_or_later: noul("Does `story` report a financing at Series A stage or later (or a comparable growth or project financing)?"),
  over_50m: noul("Does `story` report a deal, financing or round worth more than 50 million US dollars?"),
  notable_small_deal: noul(
    "Does `story` report a notable deal that may be under 50 million US dollars: a first of a kind plant, a major power purchase or offtake agreement, a large pilot, or a strategic partnership with a hyperscaler or major utility?",
  ),
  ai_infrastructure: noul("Is `story` about AI infrastructure: data centers, their power supply, power equipment, or the chips and compute supply chain?"),
} as const;

export interface SortableItem {
  title: string;
  excerpt: string | null;
  sourceName: string;
  language: "en" | "es";
}

/** The only place untrusted story text enters a Jev request. */
export function buildSortState(item: SortableItem, readerInterests: string) {
  return {
    reader: readerInterests,
    story: {
      title: item.title,
      excerpt: item.excerpt ?? "",
      source: item.sourceName,
      language: item.language,
    },
  };
}
