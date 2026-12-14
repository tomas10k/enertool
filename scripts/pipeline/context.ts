import type { SupabaseClient } from "@supabase/supabase-js";
import type { PipelineEnv } from "../../src/config/env.schema.ts";
import type { PacificNow } from "../../src/lib/runGuard.ts";
import type { StoryStats } from "./stories.ts";

/** Everything a pipeline stage needs. Stats are written to runs.stats as they change. */
export interface RunContext {
  db: SupabaseClient;
  env: PipelineEnv;
  runId: string;
  now: PacificNow;
  limit: number | null;
  stats: RunStats;
}

export interface RunStats {
  email: {
    accounts: Record<string, { messages: number; matched: number; skippedKnown: number; filed?: number; error?: string; fileError?: string }>;
    unknownSenders: Record<string, number>;
    /** Known sender, but not an issue listed in the source's include_match. */
    excluded?: number;
    stories: number;
  };
  rss: { feeds: Record<string, number>; errors: Record<string, string> };
  store: { candidates: number; inserted: number; duplicates: number; unresolved: number; failedLinks: number };
  sort: { pending: number; labeled: number; failed: number; costUsd: number; model?: string };
  spotCheck?: { checked: number; agreed: number };
  digest?: { status: string; items?: number; words?: number; problems?: number; costUsd?: number };
  extract?: { extracted: number; costUsd: number };
  /** Story log: routing before the write, logging after the send. */
  stories?: { classify: StoryStats | null; log?: StoryStats; error?: string };
  deals?: { inserted: number; lastRounds: number; error?: string };
  propose?: { proposed: string[]; failed: number; error?: string };
  timings: Record<string, number>;
}

export function emptyStats(): RunStats {
  return {
    email: { accounts: {}, unknownSenders: {}, stories: 0 },
    rss: { feeds: {}, errors: {} },
    store: { candidates: 0, inserted: 0, duplicates: 0, unresolved: 0, failedLinks: 0 },
    sort: { pending: 0, labeled: 0, failed: 0, costUsd: 0 },
    timings: {},
  };
}

/** Time a stage and record its duration in stats.timings (ms). */
export async function timed<T>(ctx: RunContext, stage: string, fn: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await fn();
  } finally {
    ctx.stats.timings[stage] = Date.now() - start;
  }
}

export async function deadLetter(ctx: RunContext, stage: string, error: unknown, payload: object, itemId?: string): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  await ctx.db.from("dead_letters").insert({ run_id: ctx.runId, stage, item_id: itemId ?? null, payload, error: message.slice(0, 2000) });
}
