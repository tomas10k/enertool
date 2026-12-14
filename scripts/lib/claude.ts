import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODELS, WEB_SEARCH_USD_PER_REQUEST, costUsd } from "../../src/config/models.ts";

// Shared Claude client plus the cost ledger (llm_calls). Every call is recorded,
// including refusals and failures (spec section 9).

let client: Anthropic | null = null;
/** Created on first use, after the calling script has loaded its env (.env.local or secrets). */
export function anthropic(): Anthropic {
  client ??= new Anthropic({ maxRetries: 2 });
  return client;
}

export interface UsageLike {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number } | null;
}

export async function recordCall(
  db: SupabaseClient,
  call: { runId: string | null; stage: string; model: string; promptVersion: string; usage: UsageLike | null; status: "ok" | "error" | "refusal" | "incomplete"; latencyMs: number; error?: string },
): Promise<number> {
  const price = call.model.startsWith("claude-sonnet") ? MODELS.write : MODELS.extract;
  const u = call.usage;
  const cost = u
    ? costUsd(price, {
        inputTokens: u.input_tokens,
        outputTokens: u.output_tokens,
        cacheReadTokens: u.cache_read_input_tokens ?? 0,
        cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
      }) + (u.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD_PER_REQUEST
    : 0;
  await db.from("llm_calls").insert({
    run_id: call.runId,
    stage: call.stage,
    provider: "claude",
    model: call.model,
    prompt_version: call.promptVersion,
    input_tokens: u?.input_tokens ?? 0,
    output_tokens: u?.output_tokens ?? 0,
    cache_read_tokens: u?.cache_read_input_tokens ?? 0,
    cache_write_tokens: u?.cache_creation_input_tokens ?? 0,
    cost_usd: Math.round(cost * 1e6) / 1e6,
    status: call.status,
    latency_ms: call.latencyMs,
    error: call.error?.slice(0, 1000) ?? null,
  });
  return cost;
}

export function stopStatus(stopReason: string | null | undefined): "ok" | "refusal" | "incomplete" {
  return stopReason === "refusal" ? "refusal" : stopReason === "max_tokens" ? "incomplete" : "ok";
}
