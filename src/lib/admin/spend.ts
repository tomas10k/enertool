import { ptDate } from "./health.ts";

// Admin Spend (spec section 9), pure: remaining credit, cost per digest, projection.

/** Today's Pacific date (a helper, so pages stay free of direct clock reads). */
export function ptToday(now = new Date()): string {
  return ptDate(now.toISOString());
}

export interface SpendRow {
  day: string; // PT date
  provider: string;
  stage: string;
  calls: number;
  cost_usd: number;
}

export interface Budget {
  provider: string;
  credit_loaded_usd: number;
  alert_threshold_usd: number;
}

/** Stages that run for each weekday digest (Jev sort plus the Claude digest stages). */
export const DIGEST_STAGES = ["sort", "spot_check", "extract", "write", "deals", "propose", "propose_research", "propose_format"];

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface ProviderSpend {
  provider: string;
  loaded: number;
  spent: number;
  remaining: number;
  threshold: number;
  projection30: number;
  alert: boolean;
}

export function providerSpend(rows: SpendRow[], budgets: Budget[], today: string): ProviderSpend[] {
  const since14 = addDays(today, -13);
  return ["jev", "claude"].map((provider) => {
    const mine = rows.filter((r) => r.provider === provider);
    const b = budgets.find((x) => x.provider === provider);
    const loaded = Number(b?.credit_loaded_usd ?? 0);
    const spent = mine.reduce((s, r) => s + Number(r.cost_usd), 0);
    const last14 = mine.filter((r) => r.day >= since14 && r.day <= today).reduce((s, r) => s + Number(r.cost_usd), 0);
    const threshold = Number(b?.alert_threshold_usd ?? 5);
    return { provider, loaded, spent, remaining: loaded - spent, threshold, projection30: (last14 / 14) * 30, alert: loaded > 0 && loaded - spent < threshold };
  });
}

/** Average daily cost of the digest stages over the last 7 days that had a digest (a write call). */
export function costPerDigest(rows: SpendRow[], today: string): number | null {
  const since = addDays(today, -6);
  const days = [...new Set(rows.filter((r) => r.stage === "write" && r.day >= since && r.day <= today).map((r) => r.day))];
  if (!days.length) return null;
  const total = rows.filter((r) => days.includes(r.day) && DIGEST_STAGES.includes(r.stage)).reduce((s, r) => s + Number(r.cost_usd), 0);
  return total / days.length;
}

/** Cost and calls by provider and stage over the last 30 days, biggest first. */
export function byStage(rows: SpendRow[], today: string): { provider: string; stage: string; calls: number; cost: number }[] {
  const since = addDays(today, -29);
  const map = new Map<string, { provider: string; stage: string; calls: number; cost: number }>();
  for (const r of rows.filter((x) => x.day >= since && x.day <= today)) {
    const k = `${r.provider}/${r.stage}`;
    const e = map.get(k) ?? { provider: r.provider, stage: r.stage, calls: 0, cost: 0 };
    e.calls += r.calls;
    e.cost += Number(r.cost_usd);
    map.set(k, e);
  }
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}
