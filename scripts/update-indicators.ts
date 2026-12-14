// Updates the home page indicators: 6 market cards and 6 power hubs. Fetches recent
// values, stores daily history and intraday points (1D chart), then recomputes
// 1 day, 1 week, 1 month and 1 year changes and the 1Y range. One failing source
// never blocks the others.
//
//   npm run indicators                    daily (last 3 weeks; power last 4 days)
//   npm run indicators -- --backfill      about 13 months of history for everything
//   npm run indicators -- --only pjm_west [--backfill]

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { updateGridOverview } from "./indicators/eia.ts";
import { marketPlans } from "./indicators/markets.ts";
import { fetchHub, POWER_SLUGS, powerDue } from "./indicators/power.ts";
import { pruneIntraday, refreshDerived, upsertDaily, upsertIntraday } from "./indicators/store.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "FRED_API_KEY"]) if (!env[k]) throw new Error(`Missing ${k}`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const backfill = process.argv.includes("--backfill");
const days = backfill ? 400 : 21;
const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
const start = ago(days);
const powerStart = backfill ? ago(400) : ago(4);
const intradayFrom = Date.now() - 4 * 86400000;

const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let indQuery = db.from("indicators").select("slug, change_unit");
if (only) indQuery = indQuery.eq("slug", only);
const { data: indicators, error: indError } = await indQuery;
if (indError) throw new Error(indError.message);
if (!env.TWELVE_DATA_API_KEY) console.log("[indicators] TWELVE_DATA_API_KEY is not set: S&P and FX use FRED and ECB");

const markets = marketPlans({ start, days, fredKey: env.FRED_API_KEY!, twelveKey: env.TWELVE_DATA_API_KEY });
let failed = 0;

for (const ind of indicators ?? []) {
  const slug = ind.slug as string;
  try {
    let note = "";
    if (POWER_SLUGS.includes(slug)) {
      const latest = (await db.from("indicator_values").select("obs_date").eq("slug", slug).order("obs_date", { ascending: false }).limit(1)).data?.[0]?.obs_date ?? null;
      if (!backfill && !only && !powerDue(slug, latest)) {
        console.log(`[indicators] ${slug.padEnd(13)} skipped: tomorrow is stored or not out yet (latest ${latest})`);
        continue;
      }
      const r = await fetchHub(slug, powerStart, env);
      await upsertDaily(db, slug, r.daily, r.source);
      await upsertIntraday(db, slug, r.hourly.filter((p) => Date.parse(p.ts) >= intradayFrom));
      note = `+${r.daily.length} days, ${r.hourly.length} hours (${r.source})`;
    } else if (markets[slug]) {
      const plan = markets[slug];
      let source = plan.source;
      let daily;
      try {
        daily = await plan.daily();
      } catch (err) {
        if (!plan.fallback) throw err;
        console.log(`[indicators] ${slug.padEnd(13)} ${plan.source} failed (${err instanceof Error ? err.message : err}), using ${plan.fallback.source}`);
        source = plan.fallback.source;
        daily = await plan.fallback.daily();
      }
      await upsertDaily(db, slug, daily, source);
      let bars = 0;
      if (plan.intraday && (source === plan.source || !plan.fallback)) {
        try {
          const points = await plan.intraday();
          await upsertIntraday(db, slug, points);
          bars = points.length;
        } catch (err) {
          console.log(`[indicators] ${slug.padEnd(13)} intraday failed: ${err instanceof Error ? err.message : err}`);
        }
      }
      note = `+${daily.length} days${plan.intraday ? `, ${bars} bars` : ""} (${source})`;
    } else {
      continue;
    }
    const c = await refreshDerived(db, slug, ind.change_unit as "%" | "bp");
    console.log(`[indicators] ${slug.padEnd(13)} ${String(c.value).padStart(10)} as of ${c.asOf}  1D ${c.d1}  1W ${c.w1}  1M ${c.m1}  1Y ${c.y1}  ${note}`);
  } catch (err) {
    failed++;
    console.log(`[indicators] ${slug.padEnd(13)} FAILED: ${err instanceof Error ? err.message : err}`);
  }
}

if (env.EIA_API_KEY && !only) {
  await updateGridOverview(db, env.EIA_API_KEY)
    .then((lines) => lines.forEach((l) => console.log(`[grid] ${l}`)))
    .catch((err) => console.log(`[grid] FAILED: ${err instanceof Error ? err.message : err}`));
}

await pruneIntraday(db).catch((err) => console.log(`[indicators] ${err.message}`));
process.exit(failed === (indicators ?? []).length ? 1 : 0);
