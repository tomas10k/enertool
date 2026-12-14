// Market cards: what to fetch for each slug, with a fallback source. S&P and FX
// come from Twelve Data (daily plus 15 minute bars); the 10Y, gas and Brent from FRED.

import type { Observation } from "../../src/lib/indicators/changes.ts";
import { ecb, ecbUsdMxn, fred } from "./sources.ts";
import type { IntradayPoint } from "./store.ts";
import { twelveDaily, twelveIntraday } from "./twelveData.ts";

/** A daily value; `source` overrides the plan's (used for estimates). */
export type SourcedObservation = Observation & { source?: string };

export interface MarketPlan {
  source: string;
  daily: () => Promise<SourcedObservation[]>;
  intraday?: () => Promise<IntradayPoint[]>;
  fallback?: { source: string; daily: () => Promise<Observation[]> };
}

export function marketPlans(opts: { start: string; days: number; fredKey: string; twelveKey: string | undefined }): Record<string, MarketPlan> {
  const { start, days, fredKey, twelveKey } = opts;
  const twelve = (symbol: string, fallback: MarketPlan["fallback"]): MarketPlan =>
    twelveKey
      ? { source: `twelvedata:${symbol}`, daily: () => twelveDaily(symbol, days, twelveKey), intraday: () => twelveIntraday(symbol, twelveKey), fallback }
      : { source: fallback!.source, daily: fallback!.daily };
  const fredSp500 = { source: "fred:SP500", daily: () => fred("SP500", start, fredKey) };
  return {
    sp500: twelveKey ? spxFromSpy(fredSp500.daily, days, twelveKey, fredSp500) : fredSp500,
    usd_mxn: twelve("USD/MXN", { source: "ecb:USDMXN", daily: () => ecbUsdMxn(start) }),
    eur_usd: twelve("EUR/USD", { source: "ecb:USD", daily: () => ecb("USD", start) }),
    us10y: { source: "fred:DGS10", daily: () => fred("DGS10", start, fredKey) },
    henry_hub: { source: "fred:DHHNGSP", daily: () => fred("DHHNGSP", start, fredKey) },
    brent: { source: "fred:DCOILBRENTEU", daily: () => fred("DCOILBRENTEU", start, fredKey) },
  };
}

/**
 * The S&P 500 index needs a paid Twelve Data plan, SPY (the ETF that tracks it) does
 * not. Official closes come from FRED (posted about 8:45am PT the next day); days
 * FRED has not posted yet are estimated as the last official close moved by SPY's
 * change since, stored with source `est:spy` until FRED's value replaces them. The
 * 1D chart is SPY's 15 minute bars at index scale.
 */
function spxFromSpy(official: () => Promise<Observation[]>, days: number, twelveKey: string, fallback: MarketPlan["fallback"]): MarketPlan {
  let ratio: number | null = null;
  return {
    source: "fred:SP500",
    fallback,
    daily: async () => {
      const [off, spy] = await Promise.all([official(), twelveDaily("SPY", days, twelveKey)]);
      const last = off[off.length - 1];
      const base = last && spy.find((o) => o.date === last.date);
      if (!last || !base) return off;
      ratio = last.value / base.value;
      const est = spy.filter((o) => o.date > last.date).map((o) => ({ date: o.date, value: Math.round(o.value * ratio! * 100) / 100, source: "est:spy" }));
      return [...off, ...est];
    },
    intraday: async () => {
      if (ratio === null) throw new Error("no SPY to S&P ratio (daily step failed)");
      const r = ratio;
      return (await twelveIntraday("SPY", twelveKey)).map((p) => ({ ts: p.ts, value: Math.round(p.value * r * 100) / 100 }));
    },
  };
}
