// Multi horizon changes for home page indicators. Markets skip weekends and
// holidays, so each window compares against the last observation on or before
// the target date. Percent changes for prices; basis points for yields.

export interface Observation {
  date: string; // YYYY-MM-DD
  value: number;
}

export interface IndicatorChanges {
  asOf: string;
  value: number;
  d1: number | null;
  w1: number | null;
  m1: number | null;
  y1: number | null;
}

function shiftDate(ymd: string, opts: { days?: number; months?: number; years?: number }): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y! - (opts.years ?? 0), m! - 1 - (opts.months ?? 0), d! - (opts.days ?? 0)));
  return dt.toISOString().slice(0, 10);
}

/** Last observation with date <= target (series sorted ascending). */
export function valueOnOrBefore(series: Observation[], target: string): Observation | null {
  let found: Observation | null = null;
  for (const o of series) {
    if (o.date <= target) found = o;
    else break;
  }
  return found;
}

export function change(current: number, reference: Observation | null, unit: "%" | "bp", maxAgeDays?: { now: string; days: number }): number | null {
  if (!reference || !Number.isFinite(reference.value)) return null;
  if (maxAgeDays && reference.date < shiftDate(maxAgeDays.now, { days: maxAgeDays.days })) return null;
  if (unit === "bp") return Math.round((current - reference.value) * 100 * 10) / 10;
  if (reference.value === 0) return null;
  return Math.round(((current - reference.value) / Math.abs(reference.value)) * 100 * 100) / 100;
}

/**
 * Changes for the latest observation. A window is null when no observation
 * exists close enough to its target (e.g. less than a year of history).
 */
export function computeChanges(input: Observation[], unit: "%" | "bp"): IndicatorChanges | null {
  const series = [...input].filter((o) => Number.isFinite(o.value)).sort((a, b) => a.date.localeCompare(b.date));
  const last = series[series.length - 1];
  if (!last) return null;
  const prior = series[series.length - 2] ?? null;
  const at = (opts: Parameters<typeof shiftDate>[1], slackDays: number) => {
    const target = shiftDate(last.date, opts);
    return change(last.value, valueOnOrBefore(series, target), unit, { now: target, days: slackDays });
  };
  return {
    asOf: last.date,
    value: last.value,
    d1: change(last.value, prior, unit, { now: last.date, days: 10 }),
    w1: at({ days: 7 }, 7),
    m1: at({ months: 1 }, 10),
    y1: at({ years: 1 }, 14),
  };
}
