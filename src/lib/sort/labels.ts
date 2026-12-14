import type { SystemOneResult } from "@typesafe-ai/sdk";
import { SORT_PROMPT_VERSION, type SORT_QUESTIONS } from "./questions.ts";

type SortResult = SystemOneResult<typeof SORT_QUESTIONS>;

export interface LabelRow {
  item_id: string;
  run_id: string | null;
  model: string;
  prompt_version: string;
  section: string;
  section_confidence: number;
  relevance: number;
  p_funding_round: number;
  p_series_a_or_later: number;
  p_over_50m: number;
  p_notable_small_deal: number;
  p_ai_infrastructure: number;
  raw: unknown;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/** Maps a Jev response to an item_labels row. Score levels 0 to 4 become relevance 0 to 1. */
export function toLabelRow(itemId: string, runId: string | null, res: SortResult): LabelRow {
  const a = res.answers;
  return {
    item_id: itemId,
    run_id: runId,
    model: res.model,
    prompt_version: SORT_PROMPT_VERSION,
    section: a.section.choice,
    section_confidence: clamp01(a.section.confidence),
    relevance: clamp01(a.relevance.score / 4),
    p_funding_round: clamp01(a.funding_round.noul),
    p_series_a_or_later: clamp01(a.series_a_or_later.noul),
    p_over_50m: clamp01(a.over_50m.noul),
    p_notable_small_deal: clamp01(a.notable_small_deal.noul),
    p_ai_infrastructure: clamp01(a.ai_infrastructure.noul),
    raw: a,
  };
}

/**
 * Reader description for the `reader` state field, built only from the settings
 * row's reader_profile (spec: the profile lives in config/settings, not in prompts).
 */
export function readerInterests(profile: { summary?: string; energy?: string; macro?: string; tech?: string; languages?: string }): string {
  return [
    profile.summary,
    profile.energy && `Energy: ${profile.energy}`,
    profile.macro && `Macro: ${profile.macro}`,
    profile.tech && `Tech: ${profile.tech}`,
    profile.languages && `Languages: ${profile.languages}`,
  ]
    .filter(Boolean)
    .join(" ");
}
