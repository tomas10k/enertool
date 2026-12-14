// Storage for the indicator job: daily and intraday upserts, the derived fields
// on `indicators` (latest value, changes, 1Y range, estimate flag), and intraday pruning.

import type { SupabaseClient } from "@supabase/supabase-js";
import { computeChanges, type Observation } from "../../src/lib/indicators/changes.ts";
import { yearRange } from "../../src/lib/indicators/range.ts";

export interface IntradayPoint {
  ts: string; // ISO timestamp, UTC
  value: number;
}

const INTRADAY_KEEP_DAYS = 4;

async function upsertChunks(db: SupabaseClient, table: string, rows: object[], onConflict: string) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

export async function upsertDaily(db: SupabaseClient, slug: string, obs: (Observation & { source?: string })[], source: string) {
  await upsertChunks(db, "indicator_values", obs.map((o) => ({ slug, obs_date: o.date, value: o.value, source: o.source ?? source })), "slug,obs_date");
}

export async function upsertIntraday(db: SupabaseClient, slug: string, points: IntradayPoint[]) {
  await upsertChunks(db, "indicator_intraday", points.map((p) => ({ slug, ts: p.ts, value: p.value })), "slug,ts");
}

export async function pruneIntraday(db: SupabaseClient) {
  const cut = new Date(Date.now() - INTRADAY_KEEP_DAYS * 86400000).toISOString();
  const { error } = await db.from("indicator_intraday").delete().lt("ts", cut);
  if (error) throw new Error(`prune intraday: ${error.message}`);
}

/** Recompute value, as_of, 1D/1W/1M/1Y changes and the 1Y range from stored history. */
export async function refreshDerived(db: SupabaseClient, slug: string, unit: "%" | "bp") {
  const since = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const history: Observation[] = [];
  let lastSource: string | null = null;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("indicator_values").select("obs_date, value, source").eq("slug", slug).gte("obs_date", since).order("obs_date").range(from, from + 999);
    if (error) throw new Error(error.message);
    history.push(...(data ?? []).map((h) => ({ date: h.obs_date as string, value: Number(h.value) })));
    if (data?.length) lastSource = data[data.length - 1]!.source as string | null;
    if (!data || data.length < 1000) break;
  }
  const c = computeChanges(history, unit);
  if (!c) throw new Error("no data");
  const range = yearRange(history);
  const { error } = await db
    .from("indicators")
    .update({ value: c.value, as_of: c.asOf, change_value: c.d1, change_1w: c.w1, change_1m: c.m1, change_1y: c.y1, low_1y: range?.low ?? null, high_1y: range?.high ?? null, is_estimate: Boolean(lastSource?.startsWith("est:")) })
    .eq("slug", slug);
  if (error) throw new Error(error.message);
  return c;
}
