// Twelve Data time series (Basic key). Daily closes and 15 minute bars, all times in UTC.
// One request is one credit; the Basic plan allows 8 a minute and 800 a day.

import type { Observation } from "../../src/lib/indicators/changes.ts";
import type { IntradayPoint } from "./store.ts";

interface Series {
  status: "ok" | "error";
  code?: number;
  message?: string;
  values?: { datetime: string; close: string }[];
}

async function timeSeries(symbol: string, interval: "1day" | "15min", outputsize: number, apiKey: string) {
  const qs = new URLSearchParams({ symbol, interval, outputsize: String(outputsize), timezone: "UTC", order: "asc", apikey: apiKey });
  const res = await fetch(`https://api.twelvedata.com/time_series?${qs}`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Twelve Data ${symbol} ${res.status}`);
  const json = (await res.json()) as Series;
  if (json.status !== "ok" || !json.values) throw new Error(`Twelve Data ${symbol}: ${json.code ?? ""} ${json.message ?? "no values"}`.trim());
  return json.values.filter((v) => Number.isFinite(Number(v.close)));
}

export async function twelveDaily(symbol: string, days: number, apiKey: string): Promise<Observation[]> {
  const values = await timeSeries(symbol, "1day", days, apiKey);
  return values.map((v) => ({ date: v.datetime.slice(0, 10), value: Number(v.close) }));
}

/** The last ~2 days of 15 minute bars (192 covers two full FX days; stocks need 26 a session). */
export async function twelveIntraday(symbol: string, apiKey: string): Promise<IntradayPoint[]> {
  const values = await timeSeries(symbol, "15min", 192, apiKey);
  return values.map((v) => ({ ts: `${v.datetime.replace(" ", "T")}Z`, value: Number(v.close) }));
}

