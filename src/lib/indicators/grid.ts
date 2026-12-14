// ISO overview for the power card's second page, from EIA's hourly grid monitor
// (EIA-930): load, net load (load minus wind and solar) and the largest source,
// all taken at the latest hour that has both demand and the fuel mix (EIA posts
// the fuel mix hours after demand).

export const FUEL_NAMES: Record<string, string> = {
  COL: "Coal",
  NG: "Natural gas",
  NUC: "Nuclear",
  OIL: "Oil",
  SUN: "Solar",
  SNB: "Solar",
  WND: "Wind",
  WAT: "Hydro",
  GEO: "Geothermal",
  BAT: "Battery",
  PS: "Pumped storage",
  OTH: "Other",
};

/** Wind and solar: subtracted from load to get net load. */
const VARIABLE = new Set(["SUN", "SNB", "WND"]);

export interface EiaRow {
  period: string; // "2026-12-10T04" (UTC hour)
  respondent: string;
  value: number | string | null;
  type?: string; // region-data: D = demand
  fueltype?: string; // fuel-type-data
}

export interface GridSnapshot {
  period: string; // ISO timestamp, UTC
  load_mw: number;
  net_load_mw: number;
  main_source: string;
  mix: Record<string, number>; // fuel name -> MW
}

const num = (v: EiaRow["value"]) => (v === null || v === "" ? NaN : Number(v));

export function gridSnapshot(respondent: string, demand: EiaRow[], fuel: EiaRow[]): GridSnapshot | null {
  const load = new Map<string, number>();
  for (const r of demand) if (r.respondent === respondent && (r.type ?? "D") === "D" && Number.isFinite(num(r.value))) load.set(r.period, num(r.value));
  const byHour = new Map<string, Map<string, number>>();
  for (const r of fuel) {
    if (r.respondent !== respondent || !r.fueltype || !Number.isFinite(num(r.value))) continue;
    const m = byHour.get(r.period) ?? new Map<string, number>();
    m.set(r.fueltype, num(r.value));
    byHour.set(r.period, m);
  }
  const hour = [...byHour.keys()].filter((h) => load.has(h)).sort().at(-1);
  if (!hour) return null;
  const fuels = byHour.get(hour)!;
  const mix: Record<string, number> = {};
  for (const [code, mw] of fuels) {
    const name = FUEL_NAMES[code] ?? "Other";
    mix[name] = (mix[name] ?? 0) + mw;
  }
  const variable = [...fuels].filter(([c]) => VARIABLE.has(c)).reduce((a, [, mw]) => a + Math.max(0, mw), 0);
  const main = Object.entries(mix).filter(([n]) => n !== "Battery" && n !== "Pumped storage").sort((a, b) => b[1] - a[1])[0];
  const loadMw = load.get(hour)!;
  return {
    period: `${hour}:00:00Z`,
    load_mw: Math.round(loadMw),
    net_load_mw: Math.round(loadMw - variable),
    main_source: main?.[0] ?? "Other",
    mix,
  };
}
