import type { SupabaseClient } from "@supabase/supabase-js";
import { TypeSafeClient } from "@typesafe-ai/sdk";
import { MODELS, costUsd } from "../../src/config/models.ts";
import { SORT_LIMITS } from "../../src/config/ingest.ts";
import type { LoggedStory } from "../../src/lib/stories/match.ts";
import { FOLLOW_QUESTIONS, followState, MATCH_QUESTIONS, matchState, STORY_PROMPT_VERSION, type StoryArticle } from "../../src/lib/stories/questions.ts";
import { pickMatch, type Judgment, type PieceType } from "../../src/lib/stories/route.ts";

// Jev calls for the story log: call 1 (match, piece type, depth) for articles the
// prefilter paired with known stories; call 2 (new fact, decision) only when matched.
// Every call writes llm_calls.

export function storyClient(apiKey: string): TypeSafeClient {
  return new TypeSafeClient({ apiKey, defaultModel: MODELS.sort.id, timeout: SORT_LIMITS.timeoutMs, retry: { maxRetries: SORT_LIMITS.maxRetries }, logLevel: "error" });
}

async function ledger(db: SupabaseClient, runId: string | null, stage: string, res: { model: string; usage: { input_tokens?: number | null; output_tokens?: number | null } } | null, started: number, err?: unknown): Promise<number> {
  const input = res?.usage.input_tokens ?? 0;
  const output = res?.usage.output_tokens ?? 0;
  const cost = res ? costUsd(MODELS.sort, { inputTokens: input, outputTokens: output }) : 0;
  await db.from("llm_calls").insert({
    run_id: runId,
    stage,
    provider: "jev",
    model: res?.model ?? MODELS.sort.id,
    prompt_version: STORY_PROMPT_VERSION,
    input_tokens: input,
    output_tokens: output,
    cost_usd: cost,
    status: err ? "error" : "ok",
    latency_ms: Date.now() - started,
    error: err ? (err instanceof Error ? err.message : String(err)).slice(0, 1000) : null,
  });
  return cost;
}

export interface JudgeResult {
  judgment: Judgment;
  story: LoggedStory | null;
  cost: number;
}

/**
 * Is `article` one of the `known` stories, and if so what is new. `follow: false`
 * skips call 2 (used for coverage only, after the send).
 */
export async function judgeArticle(
  client: TypeSafeClient,
  db: SupabaseClient,
  runId: string | null,
  article: StoryArticle,
  known: LoggedStory[],
  follow = true,
): Promise<JudgeResult> {
  let started = Date.now();
  let cost = 0;
  const m = await client
    .systemOne({ state: matchState(article, known), questions: MATCH_QUESTIONS, model: MODELS.sort.id })
    .catch(async (err) => {
      await ledger(db, runId, "story_match", null, started, err);
      throw err;
    });
  cost += await ledger(db, runId, "story_match", m, started);

  const pick = pickMatch(m.answers.match.probabilities as Record<string, number>, known.length);
  const judgment: Judgment = {
    matchIndex: pick.index,
    pMatch: Math.round(pick.p * 1000) / 1000,
    pieceType: m.answers.piece_type.choice as PieceType,
    depth: Math.round((m.answers.depth.score + 1) * 100) / 100, // levels 0 to 4 become 1 to 5
    pNewFact: 0,
    pDecision: 0,
  };
  const story = pick.index === null ? null : known[pick.index]!;
  if (!story || !follow) return { judgment, story, cost };

  started = Date.now();
  const f = await client
    .systemOne({ state: followState(article, story), questions: FOLLOW_QUESTIONS, model: MODELS.sort.id })
    .catch(async (err) => {
      await ledger(db, runId, "story_follow", null, started, err);
      throw err;
    });
  cost += await ledger(db, runId, "story_follow", f, started);
  judgment.pNewFact = Math.round(f.answers.new_fact.noul * 1000) / 1000;
  judgment.pDecision = Math.round(f.answers.decision.noul * 1000) / 1000;
  return { judgment, story, cost };
}
