import { z } from "zod";

// Defaults seeded into the `settings` table. The database row wins at runtime,
// so Tomas can edit these in Admin without a deploy. Prompts read from settings,
// never from literals inside prompt text.

export const readerProfileSchema = z.object({
  summary: z.string(),
  energy: z.string(),
  macro: z.string(),
  tech: z.string(),
  languages: z.string(),
  styleRules: z.array(z.string()),
});
export type ReaderProfile = z.infer<typeof readerProfileSchema>;

export const DEFAULT_READER_PROFILE: ReaderProfile = {
  summary:
    "MBA student at Berkeley Haas with an economics background, former consultant. Pivoting into energy, climate, AI and big tech strategy roles. Climate VC fellow.",
  energy:
    "Knows the basics of energy markets, policy and institutions (permitting, FERC, ISOs, PPAs). Wants second order context: mechanisms, who decides what, stakes and numbers, never definitions of basics.",
  macro:
    "Well versed. Only refresh technical mechanisms such as the dot plot, IORB, QT and r star.",
  tech: "Well versed. No explainers.",
  languages:
    "Mexico and Spain items stay in Spanish. European Union items and everything else are in English. Less familiar with Mexican, Spanish and EU institutions: explain their acronyms and actors briefly.",
  styleRules: ["Never use hyphens or em dashes in generated copy."],
};

export const DIGEST_SECTIONS = [
  { key: "today", title: "Today", words: 120 },
  { key: "energy", title: "Energy", words: 450 },
  { key: "macro", title: "Macro", words: 300 },
  { key: "tech", title: "Tech", words: 280 },
  { key: "deals_people", title: "Deals and People", words: 180 },
  { key: "mexico", title: "México", words: 160 },
  { key: "spain_europe", title: "España y Europa", words: 180 },
  { key: "wildcard", title: "World and other", words: 100 },
  { key: "learn", title: "Learn", words: 0 },
  { key: "listen", title: "Listen", words: 0 },
] as const;

export type DigestSectionKey = (typeof DIGEST_SECTIONS)[number]["key"];

export const DEFAULT_WORD_BUDGETS: Record<DigestSectionKey, number> = Object.fromEntries(
  DIGEST_SECTIONS.map((s) => [s.key, s.words]),
) as Record<DigestSectionKey, number>;

export const DEFAULT_THRESHOLDS = {
  /** Remaining credit (USD) below which Admin Spend raises an alert. */
  spendAlertUsd: 5,
  /** Consecutive zero item days before Health flags a source. */
  sourceZeroDays: 3,
  /** Share of Jev labels relabeled blind by Sonnet. */
  spotCheckRate: 0.05,
  /** FX move that gets flagged in Macro. */
  fxMovePct: 1,
};

/** Proper nouns that legitimately contain hyphens; the hyphen checker skips them. */
export const DEFAULT_HYPHEN_ALLOWLIST = ["X-energy", "Rolls-Royce", "ENTSO-E", "Mercedes-Benz"];
