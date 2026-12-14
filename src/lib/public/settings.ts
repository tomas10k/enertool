import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { anonClient, TAGS } from "./client";

export const PALETTES = ["verdant", "cedar", "cyanotype", "mineral", "quartz"] as const;
export type Palette = (typeof PALETTES)[number];

export const BACKGROUND_TABS = ["home", "news", "companies", "deals", "sources"] as const;
export type BackgroundTab = (typeof BACKGROUND_TABS)[number];

const settingsSchema = z.object({
  palette: z.enum(PALETTES).catch("verdant"),
  backgrounds: z
    .partialRecord(z.enum(BACKGROUND_TABS), z.string().nullable())
    .catch({}),
});
export type SiteSettings = z.infer<typeof settingsSchema>;

const DEFAULTS: SiteSettings = { palette: "verdant", backgrounds: {} };

export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(TAGS.settings);
  cacheLife("days");
  const { data, error } = await anonClient().from("site_settings").select("palette, backgrounds").maybeSingle();
  if (error) console.error("[public] site_settings query failed:", error.message);
  return data ? settingsSchema.parse(data) : DEFAULTS;
}

export interface Indicator {
  slug: string;
  label: string;
  code: string;
  value_prefix: string;
  unit: string;
  decimals: number;
  value: number | null;
  change_value: number | null;
  change_1w: number | null;
  change_1m: number | null;
  change_1y: number | null;
  change_unit: "%" | "bp";
  as_of: string | null;
  panel: "market" | "power";
  region: string | null;
  low_1y: number | null;
  high_1y: number | null;
  explainer: string | null;
  is_estimate: boolean;
}

// The cached loaders throw on a failed query (a thrown error is never cached);
// the exported wrappers log it and fall back to empty for this request only.
async function uncachedOnError<T>(load: () => Promise<T>, empty: T, what: string): Promise<T> {
  try {
    return await load();
  } catch (err) {
    console.error(`[public] ${what} query failed:`, err instanceof Error ? err.message : err);
    return empty;
  }
}

export function getIndicators(): Promise<Indicator[]> {
  return uncachedOnError(loadIndicators, [], "indicators");
}

async function loadIndicators(): Promise<Indicator[]> {
  "use cache";
  cacheTag(TAGS.indicators);
  cacheLife("hours");
  const { data, error } = await anonClient()
    .from("indicators")
    .select("slug, label, code, value_prefix, unit, decimals, value, change_value, change_1w, change_1m, change_1y, change_unit, as_of, panel, region, low_1y, high_1y, explainer, is_estimate")
    .order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as Indicator[];
}

export interface SeriesPoint {
  t: string;
  v: number;
}
export interface IndicatorSeries {
  daily: Record<string, SeriesPoint[]>;
  intraday: Record<string, SeriesPoint[]>;
}

/** One year of daily values and the latest intraday points per visible indicator, for the flipped cards. */
export function getIndicatorSeries(): Promise<IndicatorSeries> {
  return uncachedOnError(loadIndicatorSeries, { daily: {}, intraday: {} }, "indicator series");
}

async function loadIndicatorSeries(): Promise<IndicatorSeries> {
  "use cache";
  cacheTag(TAGS.indicators);
  cacheLife("hours");
  const since = new Date(Date.now() - 372 * 86400000).toISOString().slice(0, 10);
  const db = anonClient();
  const daily: IndicatorSeries["daily"] = {};
  // Page through: PostgREST caps a response at 1,000 rows.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("indicator_values")
      .select("slug, obs_date, value")
      .gte("obs_date", since)
      .order("slug")
      .order("obs_date")
      .range(from, from + 999);
    if (error) throw new Error(`indicator_values: ${error.message}`);
    for (const r of data ?? []) (daily[r.slug] ??= []).push({ t: r.obs_date, v: Number(r.value) });
    if (!data || data.length < 1000) break;
  }
  const intraday: IndicatorSeries["intraday"] = {};
  const { data: bars, error } = await db.from("indicator_intraday").select("slug, ts, value").order("slug").order("ts").limit(5000);
  if (error) throw new Error(`indicator_intraday: ${error.message}`);
  for (const r of bars ?? []) (intraday[r.slug] ??= []).push({ t: r.ts, v: Number(r.value) });
  // 1D is the 24 hours up to the latest point: one stock session, a day of FX, one power delivery day.
  for (const [slug, pts] of Object.entries(intraday)) {
    const cut = Date.parse(pts[pts.length - 1]!.t) - 24 * 3600000;
    intraday[slug] = pts.filter((p) => Date.parse(p.t) > cut);
  }
  return { daily, intraday };
}

export interface GridRow {
  iso: string;
  label: string;
  hub_slug: string | null;
  load_mw: number | null;
  net_load_mw: number | null;
  main_source: string | null;
  period: string | null;
}

export function getGridOverview(): Promise<GridRow[]> {
  return uncachedOnError(loadGridOverview, [], "grid overview");
}

/** ISO overview (EIA): load, net load, largest source per ISO. */
async function loadGridOverview(): Promise<GridRow[]> {
  "use cache";
  cacheTag(TAGS.indicators);
  cacheLife("hours");
  const { data, error } = await anonClient()
    .from("grid_overview")
    .select("iso, label, hub_slug, load_mw, net_load_mw, main_source, period")
    .order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as GridRow[];
}
