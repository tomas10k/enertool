import type { SupabaseClient } from "@supabase/supabase-js";
import { decideDailyRun, type PacificNow } from "../../src/lib/runGuard.ts";
import type { RunStats } from "./context.ts";

/**
 * Guard plus run row. Returns the run id to use, or null when the guard says skip.
 * Reruns on the same PT date reuse the row (unique kind + run_date); stages skip
 * work already done (processed messages, existing items, labeled items).
 */
export async function startDailyRun(db: SupabaseClient, now: PacificNow, force: boolean): Promise<{ runId: string | null; reason: string }> {
  const [{ data: existing }, { data: digest }] = await Promise.all([
    db.from("runs").select("id, status").eq("kind", "daily").eq("run_date", now.date).maybeSingle(),
    db.from("digests").select("sent_at").eq("kind", "daily").eq("digest_date", now.date).not("sent_at", "is", null).maybeSingle(),
  ]);
  // Done for the day once the run succeeded or today's digest went out (a partial run
  // with one broken feed must not re-run on every backup trigger after the send).
  const decision = decideDailyRun({ now, force, alreadySucceeded: existing?.status === "succeeded" || Boolean(digest) });
  if (!decision.run) return { runId: null, reason: decision.reason };

  const row = {
    kind: "daily",
    run_date: now.date,
    status: "running",
    trigger: force ? "manual" : "schedule",
    started_at: new Date().toISOString(),
    finished_at: null,
    error: null,
  };
  const { data, error } = await db.from("runs").upsert(row, { onConflict: "kind,run_date" }).select("id").single();
  if (error || !data) throw new Error(`Could not start run: ${error?.message}`);
  return { runId: data.id, reason: decision.reason };
}

export async function saveStats(db: SupabaseClient, runId: string, stats: RunStats): Promise<void> {
  await db.from("runs").update({ stats }).eq("id", runId);
}

export async function finishRun(db: SupabaseClient, runId: string, stats: RunStats, error: unknown): Promise<void> {
  const failedHard = error !== null;
  const partial = !failedHard && (stats.sort.failed > 0 || Object.keys(stats.rss.errors).length > 0 || Object.values(stats.email.accounts).some((a) => a.error));
  await db
    .from("runs")
    .update({
      status: failedHard ? "failed" : partial ? "partial" : "succeeded",
      finished_at: new Date().toISOString(),
      error: failedHard ? (error instanceof Error ? error.message : String(error)).slice(0, 2000) : null,
      stats,
    })
    .eq("id", runId);
}
