import { z } from "zod";

// Digest sections in spec order (section 5). Writer sections are the ones Claude
// fills from candidates; Today, Learn and Listen are built around them.

export const WRITER_SECTIONS = ["energy", "macro", "tech", "deals_people", "mexico", "spain_europe", "wildcard"] as const;
export type WriterSection = (typeof WRITER_SECTIONS)[number];

export const SECTION_TITLES: Record<WriterSection | "today" | "learn" | "listen", string> = {
  today: "Today",
  energy: "Energy",
  macro: "Macro",
  tech: "Tech",
  deals_people: "Deals and People",
  mexico: "México",
  spain_europe: "España y Europa",
  wildcard: "World and other",
  learn: "Learn",
  listen: "Listen",
};

/** One story the writer may use. `n` is a small per digest id; the writer never sees URLs. */
export interface Candidate {
  n: number;
  itemId: string;
  section: WriterSection;
  title: string;
  excerpt: string;
  source: string;
  sourceKind: "rss" | "email";
  region: string | null;
  language: "en" | "es";
  url: string;
  relevance: number;
  score: number;
  pFunding: number;
  companies: { slug: string; name: string }[];
  /** Distinct outlets that carried this story (near duplicates collapsed in the shortlist). */
  outlets?: number;
  /** The brief must show this story or account for it (MUST_COVER in select.ts). */
  mustCover?: boolean;
  /**
   * Story log route (src/lib/stories/route.ts). Absent or "new": a normal candidate.
   * "decision": a full item about a known story, written around what is new.
   * "developing": Still developing pool. "read": Worth the read pool.
   */
  route?: "new" | "decision" | "developing" | "read";
  /** For known stories: what the reader already read (decision, developing, read). */
  alreadyRead?: string;
  storyId?: string;
  /** Deal facts from stage 3 (only the fields that were found). */
  extraction?: Partial<{
    kind: string;
    company: string;
    amount_usd: number;
    round: string;
    investors: string[];
    buyer: string;
    deal_type: string;
    mw: number;
    technology: string;
    key_facts: string[];
  }>;
}

export interface Episode {
  n: number;
  title: string;
  show: string;
  url: string;
  /** Published within the last day (since the previous brief). */
  fresh?: boolean;
  /** Weekly: a short description, so the writer can judge the episode. */
  about?: string;
}

/**
 * Daily list format (write-v10): the sections the brief shows. Deals and People is gone
 * (Tomas, 2026-11-25): a deal goes to the section of whoever receives the money, tagged Deal;
 * executive moves are ordinary news in their topic section.
 */
export const LIST_SECTIONS = ["energy", "macro", "tech", "mexico", "spain_europe", "wildcard"] as const;
export type ListSection = (typeof LIST_SECTIONS)[number];

/** Subsections that group a section's story lines (not its paragraph). Order is display order. */
export const SUBSECTIONS = {
  energy: { projects: "Data centers, projects and power plants", grid: "Grid, utilities and policy", cleantech: "Cleantech, EVs and climate", other: "Other" },
  tech: { compute: "Compute and chips", companies: "Companies and markets", policy: "Policy and security", frontier: "Frontier tech" },
} as const;
export const SUBSECTION_KEYS = ["projects", "grid", "cleantech", "other", "compute", "companies", "policy", "frontier"] as const;

/** One story as a single line: the headline if it says what happened, else one explanatory sentence. */
const writtenItem = z.object({
  item: z.number().int(),
  /** Other candidates reporting the same event, collapsed into this item. */
  also: z.array(z.number().int()),
  line: z.string(),
  /** Energy and Tech only: the subsection key; null elsewhere. */
  sub: z.enum(SUBSECTION_KEYS).nullable(),
  /** A financing, fund close, acquisition or investment. */
  deal: z.boolean(),
});
export type WrittenItem = z.infer<typeof writtenItem>;

/** A section: the trend paragraph, every story as one line, and at most one context note. */
const writtenSection = z.object({
  paragraph: z.string(),
  items: z.array(writtenItem),
  context: z.string().nullable(),
  context_company: z.string().nullable(),
});
export type WrittenSection = z.infer<typeof writtenSection>;

export const DROP_REASONS = ["duplicate", "stale", "not_news", "off_topic"] as const;

export const writerOutputSchema = z.object({
  today: z.string(),
  sections: z.object({
    energy: writtenSection,
    macro: writtenSection,
    tech: writtenSection,
    mexico: writtenSection,
    spain_europe: writtenSection,
    wildcard: writtenSection,
  }),
  listen: z.array(z.object({ episode: z.number().int(), line: z.string() })),
  /** Updates on known stories; each closes its section's list. */
  still_developing: z.array(z.object({ item: z.number().int(), section: z.enum(LIST_SECTIONS), line: z.string() })),
  worth_reading: z.array(z.object({ item: z.number().int(), line: z.string() })),
  /** Must cover candidates the writer does not show, with the reason. */
  dropped: z.array(z.object({ item: z.number().int(), reason: z.enum(DROP_REASONS) })),
});
export type WriterOutput = z.infer<typeof writerOutputSchema>;

/** Stored in digests.content and rendered for email and /news. URLs are attached by code. */
export interface DigestContent {
  date: string;
  kind: "daily" | "weekly";
  today: string;
  /**
   * "list" (daily, from write-v10): each section is a trend paragraph (synthesis), one line
   * per story (headline only, summary empty), updates, then one context note. Absent: the
   * older format with three sentence items.
   * "stories" (weekly, from weekly-v3): a long intro (paragraphs split by a blank line), then per
   * section a paragraph and its 3 to 5 stories of the week, each with its best read.
   */
  format?: "list" | "stories";
  sections: {
    key: WriterSection;
    title: string;
    /** Weekly: the section's week in a few sentences. Daily list format: the trend paragraph. */
    synthesis?: string | null;
    /** Daily list format: one context note at the bottom of the section. */
    note?: { text: string; slug: string | null; name: string | null } | null;
    items: {
      headline: string;
      summary: string;
      source: string;
      url: string;
      context: { text: string; slug: string | null; name: string | null } | null;
      /** Daily list format: subsection title (Energy and Tech) and the Deal tag. */
      sub?: string;
      deal?: boolean;
      /** Weekly stories format: the best piece on the story, and why it is the best. */
      read?: { headline: string; source: string; url: string; line: string };
    }[];
  }[];
  learn: { name: string; slug: string; line: string }[];
  listen: { show: string; title: string; url: string; line: string }[];
  /** Daily: one line updates on stories the reader already read. */
  developing?: { line: string; source: string; url: string; section?: WriterSection }[];
  /** Weekly roundup only: "Tie it all together" paragraphs. */
  tie?: string[];
  /** "Worth the read": analysis and opinion (daily: on known stories; weekly: the week's best). */
  reads?: { headline: string; source: string; url: string; line: string }[];
  /** Weekly stories format: news since Friday's brief, one line each (Monday does not repeat them). */
  weekend?: { line: string; source: string; url: string; section: WriterSection; deal?: boolean }[];
  /** Weekly only (weekly-v2): the week's most covered stories, how they evolved, and the best read on each. */
  big?: { title: string; text: string; read: { headline: string; source: string; url: string; line: string } | null }[];
  warning: string | null;
}
