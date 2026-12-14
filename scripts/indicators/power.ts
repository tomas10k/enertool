// Power hubs: GridStatus day ahead hourly prices; ERCOT's own API is the fallback
// for ERCOT North (daily averages only).

import type { Observation } from "../../src/lib/indicators/changes.ts";
import { gridStatusHub, HUBS, marketDay } from "./gridStatus.ts";
import { ercotNorth } from "./sources.ts";
import type { IntradayPoint } from "./store.ts";

export interface PowerResult {
  source: string;
  daily: Observation[];
  hourly: IntradayPoint[];
}

const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Fetch one hub from `start` through tomorrow's delivery day (day ahead prices post the afternoon before). */
export async function fetchHub(slug: string, start: string, env: NodeJS.ProcessEnv): Promise<PowerResult> {
  const hub = HUBS[slug];
  if (!hub) throw new Error(`unknown hub ${slug}`);
  const end = ymd(Date.now() + 3 * 86400000); // UTC end: covers tomorrow's delivery day in every market time zone
  try {
    if (!env.GRIDSTATUS_API_KEY) throw new Error("GRIDSTATUS_API_KEY is not set");
    const r = await gridStatusHub(hub, start, end, env.GRIDSTATUS_API_KEY);
    return { source: `gridstatus:${hub.dataset}`, ...r };
  } catch (err) {
    if (slug !== "ercot_north") throw err;
    console.log(`[indicators] ercot_north   GridStatus failed (${err instanceof Error ? err.message : err}), using the ERCOT API`);
    const daily = await ercotNorth(start, end, { username: env.ERCOT_USERNAME ?? "", password: env.ERCOT_PASSWORD ?? "", subscriptionKey: env.ERCOT_SUBSCRIPTION_KEY ?? "" });
    return { source: "ercot:HB_NORTH", daily, hourly: [] };
  }
}

export const POWER_SLUGS = Object.keys(HUBS);

/**
 * GridStatus allows 250 requests a month, and the job starts up to 4 times a weekday.
 * Ask for a hub only when it can add something: after noon PT (day ahead prices for
 * tomorrow are out by then in every market) and only while tomorrow is still missing.
 */
export function powerDue(slug: string, latestStored: string | null, now = new Date()): boolean {
  const hub = HUBS[slug];
  if (!hub) return false;
  const ptHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(now));
  if (ptHour < 12) return false;
  const tomorrow = marketDay(new Date(now.getTime() + 86400000).toISOString(), hub.tz);
  return !latestStored || latestStored < tomorrow;
}
