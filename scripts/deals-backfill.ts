// One time (or occasional) backfill: extract v2 deal facts over the last N days, then
// publish deals and, with --propose, draft cards for untracked companies.
//
//   npm run deals:backfill -- [--days 30] [--dry-run] [--propose]

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { publishDeals } from "./pipeline/deals.ts";
import { runExtraction } from "./pipeline/extract.ts";
import { proposeCompanies } from "./pipeline/propose.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "ANTHROPIC_API_KEY"]) if (!env[k]) throw new Error(`Missing ${k}`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const days = args.includes("--days") ? Number(args[args.indexOf("--days") + 1]) : 30;
const dryRun = args.includes("--dry-run");

const ex = await runExtraction(db, null, 3, { sinceHours: days * 24, cap: 300 });
console.log(`[backfill] extracted ${ex.extracted} stories ($${ex.costUsd.toFixed(4)})`);
const deals = await publishDeals(db, { sinceDays: days, dryRun });
console.log(`[backfill] ${dryRun ? "would publish" : "published"} ${deals.inserted.length} deals; last round updated on ${deals.lastRounds} tracked companies`);
for (const d of deals.inserted) console.log(`  ${d.kind.padEnd(7)} ${(d.sector ?? "").padEnd(6)} ${d.company}${d.buyer ? ` ← ${d.buyer}` : ""} ${d.amount_usd ? `$${Math.round(d.amount_usd / 1e6)}M` : ""} ${d.mw ? `${d.mw} MW` : ""} ${d.round ?? d.deal_type ?? ""} · ${d.source_name}`);
if (args.includes("--propose")) {
  const p = await proposeCompanies(db, { runId: null, sinceDays: days, dryRun });
  console.log(`[backfill] ${dryRun ? "would propose" : "proposed"}: ${p.proposed.join(", ") || "none"}${p.failed ? ` (${p.failed} failed)` : ""}`);
}
process.exit(0);
