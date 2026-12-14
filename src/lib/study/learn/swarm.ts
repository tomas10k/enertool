// Company swarm: one lane per space, x = valuation on a log scale, the top few per lane.
// Pure layout so the tests can pin it: bubbles never overlap inside a lane.

export interface Lane {
  key: string;
  label: string;
  categories: string[];
}

export const LANES: Lane[] = [
  { key: "fusion", label: "Fusion", categories: ["fusion"] },
  { key: "firm", label: "Nuclear and geothermal", categories: ["nuclear", "geothermal"] },
  { key: "storage", label: "Storage", categories: ["long duration storage", "thermal storage", "home storage and VPP"] },
  { key: "batteries", label: "Batteries and materials", categories: ["batteries and materials"] },
  { key: "developers", label: "Developers and IPPs", categories: ["renewable developer and IPP", "solar", "wind"] },
  { key: "hydrogen", label: "Hydrogen and fuels", categories: ["hydrogen and fuels"] },
  { key: "grid", label: "Grid and power gear", categories: ["power equipment", "grid hardware", "grid software", "energy software"] },
  { key: "compute", label: "Data centers and compute", categories: ["data center developer", "compute and chips", "AI and software"] },
];

export function laneOf(category: string): Lane | null {
  return LANES.find((l) => l.categories.includes(category)) ?? null;
}

/** Valuation axis in $M: $50M to $20B. */
export const AXIS_MIN = 50;
export const AXIS_MAX = 20_000;
export const AXIS_TICKS = [100, 1_000, 10_000];

export function valueX(valuationM: number): number {
  const v = Math.min(AXIS_MAX, Math.max(AXIS_MIN, valuationM));
  return Math.log(v / AXIS_MIN) / Math.log(AXIS_MAX / AXIS_MIN);
}

/** Bubble diameter in px: bigger valuation, bigger logo. */
export function bubbleSize(valuationM: number, min = 30, max = 52): number {
  return Math.round(min + (max - min) * valueX(valuationM));
}

export interface SwarmInput {
  id: string;
  valuationM: number;
}

export interface Placed<T> {
  item: T;
  /** Center, px from the lane's left edge and vertical middle. */
  x: number;
  y: number;
  size: number;
}

/**
 * Beeswarm: biggest first, each bubble at its valuation's x, nudged up or down
 * (alternating, growing) until it clears everything placed before it.
 */
export function layoutLane<T extends SwarmInput>(items: T[], width: number, pad = 2): Placed<T>[] {
  const placed: Placed<T>[] = [];
  const sorted = [...items].sort((a, b) => b.valuationM - a.valuationM);
  for (const item of sorted) {
    const size = bubbleSize(item.valuationM);
    const x = size / 2 + valueX(item.valuationM) * (width - size);
    const clear = (y: number) =>
      placed.every((p) => Math.hypot(p.x - x, p.y - y) >= (p.size + size) / 2 + pad);
    let y = 0;
    for (let step = 1; !clear(y); step++) y = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 6;
    placed.push({ item, x, y, size });
  }
  return placed;
}

/** Height a lane needs to show every bubble. */
export function laneHeight(placed: Placed<unknown>[], min = 64): number {
  const reach = Math.max(0, ...placed.map((p) => Math.abs(p.y) + p.size / 2));
  return Math.max(min, Math.ceil(reach * 2) + 8);
}

/** The top n by valuation in each lane. */
export function topByLane<T extends { category: string; valuationM: number }>(rows: T[], n: number): Map<string, T[]> {
  const out = new Map<string, T[]>(LANES.map((l) => [l.key, []]));
  for (const r of rows) {
    const lane = laneOf(r.category);
    if (lane) out.get(lane.key)!.push(r);
  }
  for (const [k, list] of out) out.set(k, list.sort((a, b) => b.valuationM - a.valuationM).slice(0, n));
  return out;
}
