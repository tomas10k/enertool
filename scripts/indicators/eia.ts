// EIA hourly grid monitor (EIA-930, api.eia.gov v2, free key): demand and generation
// by fuel for the 7 US ISOs, the last 48 hours in two requests. Feeds `grid_overview`.

import type { SupabaseClient } from "@supabase/supabase-js";
import { gridSnapshot, type EiaRow } from "../../src/lib/indicators/grid.ts";

const BASE = "https://api.eia.gov/v2/electricity/rto";

async function hourly(route: "region-data" | "fuel-type-data", respondents: string[], apiKey: string, extra = ""): Promise<EiaRow[]> {
  const start = new Date(Date.now() - 48 * 3600000).toISOString().slice(0, 13);
  const facets = respondents.map((r) => `&facets[respondent][]=${encodeURIComponent(r)}`).join("");
  const url = `${BASE}/${route}/data/?api_key=${apiKey}&frequency=hourly&data[0]=value&start=${start}&sort[0][column]=period&sort[0][direction]=desc&length=5000${facets}${extra}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`EIA ${route} ${res.status}`);
  const json = (await res.json()) as { response?: { data?: EiaRow[] }; error?: string };
  if (!json.response?.data) throw new Error(`EIA ${route}: ${json.error ?? "no data"}`);
  return json.response.data;
}

export async function updateGridOverview(db: SupabaseClient, apiKey: string): Promise<string[]> {
  const { data: isos, error } = await db.from("grid_overview").select("iso, respondent");
  if (error) throw new Error(error.message);
  const respondents = (isos ?? []).map((i) => i.respondent as string);
  const [demand, fuel] = await Promise.all([hourly("region-data", respondents, apiKey, "&facets[type][]=D"), hourly("fuel-type-data", respondents, apiKey)]);
  const lines: string[] = [];
  for (const iso of isos ?? []) {
    const snap = gridSnapshot(iso.respondent, demand, fuel);
    if (!snap) {
      lines.push(`${iso.iso}: no complete hour`);
      continue;
    }
    const { error: upErr } = await db.from("grid_overview").update({ ...snap, updated_at: new Date().toISOString() }).eq("iso", iso.iso);
    if (upErr) throw new Error(upErr.message);
    lines.push(`${iso.iso}: ${snap.load_mw} MW, net ${snap.net_load_mw}, ${snap.main_source} (${snap.period})`);
  }
  return lines;
}
