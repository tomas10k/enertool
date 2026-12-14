// Imports a PitchBook company screen (.xlsx) into companies. Idempotent: rows are
// matched by pitchbook_name; tracker fields are refreshed, descriptions are kept.
//
//   npm run import:companies -- "/path/to/screen.xlsx"

import { execFileSync } from "node:child_process";
import { assignSlugs, cleanCompanyName, type PitchbookRow } from "../src/lib/companies/importClean.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run import:companies -- "/path/to/screen.xlsx"');
  process.exit(1);
}

const raw = JSON.parse(execFileSync("python3", ["-I", "scripts/lib/readXlsx.py", file], { encoding: "utf8" })) as unknown[][];
const header = (raw[0] ?? []).map((h) => String(h ?? "").trim().toLowerCase());
const col = (label: RegExp) => header.findIndex((h) => label.test(h));
const idx = { name: col(/^company$/), val: col(/valuation/), industry: col(/industry/), hq: col(/hq|location/), country: col(/country/) };
if (idx.name < 0) throw new Error(`No "Company" column in ${header.join(", ")}`);

const rows: PitchbookRow[] = raw.slice(1).map((r) => ({
  name: String(r[idx.name] ?? "").trim(),
  valuationUsdM: r[idx.val] === null || r[idx.val] === undefined || r[idx.val] === "" ? null : Number(r[idx.val]),
  industry: idx.industry >= 0 ? (r[idx.industry] as string | null) : null,
  hq: idx.hq >= 0 ? (r[idx.hq] as string | null) : null,
  country: idx.country >= 0 ? (r[idx.country] as string | null) : null,
})).filter((r) => r.name);

const env = loadJobEnv();
const db = serviceClient(env);
const { data: existing } = await db.from("companies").select("id, slug, pitchbook_name");
const byPitchbook = new Map((existing ?? []).filter((c) => c.pitchbook_name).map((c) => [c.pitchbook_name as string, c]));
const otherSlugs = new Set((existing ?? []).filter((c) => !c.pitchbook_name).map((c) => c.slug as string));

const newRows = rows.filter((r) => !byPitchbook.has(r.name));
const slugs = assignSlugs(newRows, new Set([...otherSlugs, ...[...byPitchbook.values()].map((c) => c.slug as string)]));
const slugFor = new Map(newRows.map((r, i) => [r.name, slugs[i]!]));

const tracker = (r: PitchbookRow) => ({
  pitchbook_name: r.name,
  pitchbook_industry: r.industry,
  hq_location: r.hq,
  country: r.country,
  valuation_usd_m: r.valuationUsdM,
  valuation_source: "PitchBook",
});

let inserted = 0;
let updated = 0;
for (const r of rows) {
  const found = byPitchbook.get(r.name);
  if (found) {
    const { error } = await db.from("companies").update(tracker(r)).eq("id", found.id);
    if (error) throw new Error(`${r.name}: ${error.message}`);
    updated++;
    continue;
  }
  const { error } = await db.from("companies").insert({
    ...tracker(r),
    slug: slugFor.get(r.name),
    name: cleanCompanyName(r.name).name,
    category: "other",
    status: "approved",
    description_status: "missing",
  });
  if (error) throw new Error(`${r.name}: ${error.message}`);
  inserted++;
}
console.log(`[import] ${rows.length} rows: ${inserted} new, ${updated} updated`);
process.exit(0);
