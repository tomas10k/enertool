// Pinned model IDs and pricing. Verified against official docs on 2026-11-20.
// Change a model only together with a golden day eval run (spec section 11).
//
// Jev: https://docs.typesafe.ai/models  (aliases jev-latest / jev-preview move; pin the version)
// Claude: Anthropic models overview and pricing pages.

export type Provider = "jev" | "claude";

export interface ModelPrice {
  provider: Provider;
  id: string;
  /** USD per million input tokens. */
  inputPerMTok: number;
  /** USD per million output tokens. */
  outputPerMTok: number;
  /** USD per million cache read input tokens (Claude only). */
  cacheReadPerMTok?: number;
  /** USD per million cache write input tokens, 5 minute TTL (Claude only). */
  cacheWritePerMTok?: number;
}

export const MODELS = {
  /** Stage 2 Sort: typed labels only. Output tokens are free. */
  sort: {
    provider: "jev",
    id: "jev-1.14.0",
    inputPerMTok: 0.042,
    outputPerMTok: 0,
  },
  /** Stages 3 Extract and 6 Propose. Price applies to prompts up to 100K tokens. */
  extract: {
    provider: "claude",
    id: "claude-haiku-5-5",
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    cacheReadPerMTok: 0.01,
    cacheWritePerMTok: 0.125,
  },
  /** Stage 4 Write, plus the 5% Jev label spot check. */
  write: {
    provider: "claude",
    id: "claude-sonnet-5-5",
    inputPerMTok: 2,
    outputPerMTok: 10,
    cacheReadPerMTok: 0.1,
    cacheWritePerMTok: 2.5,
  },
} as const satisfies Record<string, ModelPrice>;

export type ModelRole = keyof typeof MODELS;

/** Claude web search server tool: USD per search request (billed on top of tokens). */
export const WEB_SEARCH_USD_PER_REQUEST = 0.01;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

/** Cost in USD for one call, rounded to 6 decimals (matches llm_calls.cost_usd). */
export function costUsd(model: ModelPrice, usage: TokenUsage): number {
  const perToken = (perMTok: number | undefined) => (perMTok ?? 0) / 1_000_000;
  const raw =
    usage.inputTokens * perToken(model.inputPerMTok) +
    usage.outputTokens * perToken(model.outputPerMTok) +
    (usage.cacheReadTokens ?? 0) * perToken(model.cacheReadPerMTok ?? model.inputPerMTok) +
    (usage.cacheWriteTokens ?? 0) * perToken(model.cacheWritePerMTok ?? model.inputPerMTok);
  return Math.round(raw * 1_000_000) / 1_000_000;
}
