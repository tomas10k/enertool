import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODELS } from "../../src/config/models.ts";
import { DEFAULT_THRESHOLDS } from "../../src/config/readerProfile.ts";
import { readerInterests } from "../../src/lib/sort/labels.ts";
import { agrees, sampleForCheck, SPOT_CHECK_PROMPT_VERSION, spotCheckSchema, spotCheckSystem, spotCheckUser } from "../../src/lib/sort/spotCheck.ts";
import { anthropic, recordCall, stopStatus } from "../lib/claude.ts";
import type { RunContext } from "./context.ts";

interface LabelRow {
  item_id: string;
  section: string;
  relevance: number;
  items: { title: string; excerpt: string | null; sources: { name: string } | null };
}

/** Blind Sonnet relabel of a sample of this run's Jev labels. Never fails the run. */
export async function spotCheck(ctx: RunContext): Promise<void> {
  const { data } = await ctx.db.from("item_labels").select("item_id, section, relevance, items(title, excerpt, sources(name))").eq("run_id", ctx.runId).limit(2000);
  const rows = (data ?? []) as unknown as LabelRow[];
  if (!rows.length) return;
  const { data: settings } = await ctx.db.from("settings").select("reader_profile, thresholds").limit(1).maybeSingle();
  const rate = Number((settings?.thresholds as { spotCheckRate?: number } | null)?.spotCheckRate ?? DEFAULT_THRESHOLDS.spotCheckRate);
  const sample = sampleForCheck(rows, rate);

  const started = Date.now();
  const res = await anthropic().messages.parse({
    model: MODELS.write.id,
    max_tokens: 4000,
    output_config: { format: zodOutputFormat(spotCheckSchema), effort: "low" },
    system: [{ type: "text", text: spotCheckSystem(readerInterests((settings?.reader_profile ?? {}) as Record<string, string>)), cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: spotCheckUser(sample.map((r) => ({ title: r.items.title, excerpt: r.items.excerpt, source: r.items.sources?.name ?? "Source" }))) }],
  });
  const status = stopStatus(res.stop_reason);
  await recordCall(ctx.db, { runId: ctx.runId, stage: "spot_check", model: res.model, promptVersion: SPOT_CHECK_PROMPT_VERSION, usage: res.usage, status, latencyMs: Date.now() - started });
  if (status !== "ok" || !res.parsed_output) return;

  const checks = res.parsed_output.labels.flatMap((l) => {
    const row = sample[l.story - 1];
    if (!row) return [];
    return [{
      item_id: row.item_id,
      run_id: ctx.runId,
      jev_section: row.section,
      jev_relevance: row.relevance,
      check_section: l.section,
      check_relevance: l.relevance / 4,
      agree: agrees(row, l),
      model: res.model,
    }];
  });
  if (checks.length) await ctx.db.from("label_checks").insert(checks);
  ctx.stats.spotCheck = { checked: checks.length, agreed: checks.filter((c) => c.agree).length };
}
