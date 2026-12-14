// GridStatus hosted API (free key): hourly day ahead prices at the six power hubs.
// Daily value = average of the delivery day's hours in the market's local time;
// the hourly prices of the latest delivery day feed the 1D chart.

import type { Observation } from "../../src/lib/indicators/changes.ts";
import type { IntradayPoint } from "./store.ts";

export interface Hub {
  dataset: string;
  location: string;
  /** Price column: `lmp` for most ISOs, `spp` for ERCOT settlement point prices. */
  price: string;
  /** Market time zone: delivery days are counted in it. MISO runs on Eastern Standard Time all year. */
  tz: string;
}

// Dataset IDs and columns checked against the GridStatus catalog (2026-12-10).
export const HUBS: Record<string, Hub> = {
  caiso_np15: { dataset: "caiso_lmp_day_ahead_hourly", location: "TH_NP15_GEN-APND", price: "lmp", tz: "America/Los_Angeles" },
  ercot_north: { dataset: "ercot_spp_day_ahead_hourly", location: "HB_NORTH", price: "spp", tz: "America/Chicago" },
  pjm_west: { dataset: "pjm_lmp_day_ahead_hourly", location: "WESTERN HUB", price: "lmp", tz: "America/New_York" },
  miso_indiana: { dataset: "miso_lmp_day_ahead_hourly", location: "INDIANA.HUB", price: "lmp", tz: "Etc/GMT+5" },
  nyiso_zone_j: { dataset: "nyiso_lmp_day_ahead_hourly", location: "N.Y.C.", price: "lmp", tz: "America/New_York" },
  isone_mass: { dataset: "isone_lmp_day_ahead_hourly", location: ".H.INTERNAL_HUB", price: "lmp", tz: "America/New_York" },
  spp_south: { dataset: "spp_lmp_day_ahead_hourly", location: "SPPSOUTH_HUB", price: "lmp", tz: "America/Chicago" },
};

/** Delivery day (YYYY-MM-DD) of a UTC hour in the market's time zone. */
export function marketDay(utc: string, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(utc));
}

// Free plan: 1 request a second, 250 a month. Every call goes through here.
let last = 0;
async function paced() {
  const wait = last + 1200 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
}

type Row = Record<string, string | number | null>;

async function query(hub: Hub, start: string, end: string, apiKey: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let page = 1; ; page++) {
    const qs = new URLSearchParams({
      start_time: start,
      end_time: end,
      filter_column: "location",
      filter_value: hub.location,
      columns: `interval_start_utc,location,${hub.price}`,
      page_size: "50000",
      page: String(page),
    });
    await paced();
    const res = await fetch(`https://api.gridstatus.io/v1/datasets/${hub.dataset}/query?${qs}`, {
      headers: { "x-api-key": apiKey, "Accept-Encoding": "gzip" },
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error(`GridStatus ${hub.dataset} ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = (await res.json()) as { data: Row[]; meta?: { hasNextPage?: boolean } };
    rows.push(...json.data);
    if (!json.meta?.hasNextPage) break;
  }
  return rows;
}

/** Hourly prices from `start` to `end` (YYYY-MM-DD, end exclusive): daily averages and hourly points. */
export async function gridStatusHub(hub: Hub, start: string, end: string, apiKey: string): Promise<{ daily: Observation[]; hourly: IntradayPoint[] }> {
  const rows = await query(hub, start, end, apiKey);
  const hourly: IntradayPoint[] = [];
  const byDay = new Map<string, number[]>();
  for (const r of rows) {
    const price = Number(r[hub.price]);
    if (r[hub.price] === null || !Number.isFinite(price)) continue;
    const utc = new Date(String(r.interval_start_utc)).toISOString();
    hourly.push({ ts: utc, value: price });
    const day = marketDay(utc, hub.tz);
    byDay.set(day, [...(byDay.get(day) ?? []), price]);
  }
  const daily = [...byDay]
    .filter(([, v]) => v.length >= 23) // a full delivery day (23 or 25 hours on DST days)
    .map(([date, v]) => ({ date, value: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 }))
    .sort((a, b) => a.date.localeCompare(b.date));
  hourly.sort((a, b) => a.ts.localeCompare(b.ts));
  return { daily, hourly };
}
