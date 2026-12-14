import { TypeSafeClient } from "@typesafe-ai/sdk";
import { MODELS, costUsd } from "../../src/config/models.ts";
import { SORT_LIMITS } from "../../src/config/ingest.ts";
import { mapLimited } from "../../src/lib/limiter.ts";
import { readerInterests, toLabelRow } from "../../src/lib/sort/labels.ts";
import { buildSortState, SORT_PROMPT_VERSION, SORT_QUESTIONS } from "../../src/lib/sort/questions.ts";
import { deadLetter, type RunContext } from "./context.ts";

interface PendingItem {
  id: string;
  title: string;
  excerpt: string | null;
  language: "en" | "es";
  sources: { name: string } | null;
}

/** Items from the last 3 days with no label and no open dead letter (checkpointed). */
async function pendingItems(ctx: RunContext): Promise<PendingItem[]> {
  const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  const { data: items } = await ctx.db
    .from("items")
    .select("id, title, excerpt, language, sources(name)")
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(2000);
  const all = (items ?? []) as unknown as PendingItem[];
  if (!all.length) return [];

  const done = new Set<string>();
  for (let i = 0; i < all.length; i += 200) {
    const ids = all.slice(i, i + 200).map((x) => x.id);
    const [labels, dead] = await Promise.all([
      ctx.db.from("item_labels").select("item_id").in("item_id", ids),
      ctx.db.from("dead_letters").select("item_id").in("item_id", ids).is("resolved_at", null),
    ]);
    [...(labels.data ?? []), ...(dead.data ?? [])].forEach((r: { item_id: string }) => done.add(r.item_id));
  }
  const pending = all.filter((x) => !done.has(x.id));
  return ctx.limit ? pending.slice(0, ctx.limit) : pending;
}

export async function sortItems(ctx: RunContext): Promise<void> {
  const pending = await pendingItems(ctx);
  ctx.stats.sort.pending = pending.length;
  if (!pending.length) return;

  const { data: settings } = await ctx.db.from("settings").select("reader_profile").limit(1).maybeSingle();
  const reader = readerInterests((settings?.reader_profile ?? {}) as Record<string, string>);

  const client = new TypeSafeClient({
    apiKey: ctx.env.TYPESAFE_API_KEY,
    defaultModel: MODELS.sort.id,
    timeout: SORT_LIMITS.timeoutMs,
    retry: { maxRetries: SORT_LIMITS.maxRetries },
    logLevel: "error",
  });

  await mapLimited(
    pending,
    async (item) => {
      const started = Date.now();
      try {
        const res = await client.systemOne({
          state: buildSortState({ title: item.title, excerpt: item.excerpt, sourceName: item.sources?.name ?? "unknown", language: item.language }, reader),
          questions: SORT_QUESTIONS,
          model: MODELS.sort.id,
        });
        const inputTokens = res.usage.input_tokens ?? 0;
        const cost = costUsd(MODELS.sort, { inputTokens, outputTokens: res.usage.output_tokens ?? 0 });
        ctx.stats.sort.model = res.model;

        const { error } = await ctx.db.from("item_labels").upsert(toLabelRow(item.id, ctx.runId, res), { onConflict: "item_id" });
        if (error) throw new Error(`item_labels upsert: ${error.message}`);
        await ledger(ctx, "ok", res.model, inputTokens, res.usage.output_tokens ?? 0, cost, Date.now() - started);
        ctx.stats.sort.labeled++;
        ctx.stats.sort.costUsd = Math.round((ctx.stats.sort.costUsd + cost) * 1e6) / 1e6;
      } catch (err) {
        ctx.stats.sort.failed++;
        await ledger(ctx, "error", MODELS.sort.id, 0, 0, 0, Date.now() - started, err);
        await deadLetter(ctx, "sort", err, { title: item.title }, item.id);
      }
    },
    { concurrency: SORT_LIMITS.concurrency, perSecond: SORT_LIMITS.requestsPerSecond },
  );
}

async function ledger(ctx: RunContext, status: "ok" | "error", model: string, input: number, output: number, cost: number, latency: number, err?: unknown) {
  await ctx.db.from("llm_calls").insert({
    run_id: ctx.runId,
    stage: "sort",
    provider: "jev",
    model,
    prompt_version: SORT_PROMPT_VERSION,
    input_tokens: input,
    output_tokens: output,
    cost_usd: cost,
    status,
    latency_ms: latency,
    error: err ? (err instanceof Error ? err.message : String(err)).slice(0, 1000) : null,
  });
}
