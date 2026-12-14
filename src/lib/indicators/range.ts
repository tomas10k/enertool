// Where today's value sits in its trailing one year range, so a number reads as
// high or low at a glance. Pure and shared by the update job and the home page.

import type { Observation } from "./changes.ts";

export interface YearRange {
  low: number;
  high: number;
  /** 0 at the 1Y low, 1 at the 1Y high; null when the range is flat. */
  position: number | null;
}

export type RangeLabel = "Near 1Y high" | "Near 1Y low" | null;

/** Edge band: the top or bottom 15% of the range gets a label. */
export const EDGE = 0.15;

function minusOneYear(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y! - 1, m! - 1, d!)).toISOString().slice(0, 10);
}

/** 1Y low and high of the observations within a year of the latest one. */
export function yearRange(input: Observation[]): YearRange | null {
  const series = input.filter((o) => Number.isFinite(o.value));
  if (!series.length) return null;
  const lastDate = series.reduce((a, o) => (o.date > a ? o.date : a), series[0]!.date);
  const from = minusOneYear(lastDate);
  const window = series.filter((o) => o.date > from);
  const values = window.map((o) => o.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const last = window.find((o) => o.date === lastDate)!.value;
  return { low, high, position: rangePosition(last, low, high) };
}

export function rangePosition(value: number | null, low: number | null, high: number | null): number | null {
  if (value === null || low === null || high === null) return null;
  if (!(high > low)) return null;
  return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

export function rangeLabel(position: number | null): RangeLabel {
  if (position === null) return null;
  if (position >= 1 - EDGE) return "Near 1Y high";
  if (position <= EDGE) return "Near 1Y low";
  return null;
}
