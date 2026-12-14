// Chart windows for the flipped home cards: slice a daily series to 1W, 1M or 1Y
// (or take the intraday points for 1D) and give the change over that window.

import { change, type Observation } from "./changes.ts";

export const WINDOWS = ["1D", "1W", "1M", "1Y"] as const;
export type Window = (typeof WINDOWS)[number];

export interface Point {
  /** YYYY-MM-DD for daily points, ISO timestamp for intraday ones. */
  t: string;
  v: number;
}

function startOf(window: Exclude<Window, "1D">, lastDate: string): string {
  const [y, m, d] = lastDate.split("-").map(Number);
  const back = window === "1W" ? { y: 0, m: 0, d: 7 } : window === "1M" ? { y: 0, m: 1, d: 0 } : { y: 1, m: 0, d: 0 };
  return new Date(Date.UTC(y! - back.y, m! - 1 - back.m, d! - back.d)).toISOString().slice(0, 10);
}

/**
 * Points for a window. Daily windows start at the last observation on or
 * before the window start, so the first point is the baseline the change is
 * measured from (matching computeChanges). 1D uses the intraday points as is.
 */
export function windowPoints(window: Window, daily: Point[], intraday: Point[]): Point[] {
  if (window === "1D") return intraday;
  if (!daily.length) return [];
  const start = startOf(window, daily[daily.length - 1]!.t);
  let first = daily.findIndex((p) => p.t > start);
  if (first === -1) return daily.slice(-1);
  if (first > 0 && daily[first - 1]!.t <= start) first -= 1;
  return daily.slice(first);
}

/** Change from the first to the last point, in % or bp like the home grid. */
export function windowChange(points: Point[], unit: "%" | "bp"): number | null {
  if (points.length < 2) return null;
  const first: Observation = { date: points[0]!.t, value: points[0]!.v };
  return change(points[points.length - 1]!.v, first, unit);
}

/** Which windows have data: 1D only when there are intraday points. */
export function availableWindows(hasIntraday: boolean): Window[] {
  return hasIntraday ? [...WINDOWS] : WINDOWS.filter((w) => w !== "1D");
}
