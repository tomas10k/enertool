// Writes website, category and card descriptions for companies that have none.
// Sonnet + web search researches the exact company, Haiku formats the card, code
// validates it (scripts/pipeline/describeCompany.ts, shared with daily proposals).
// Resumable (skips described companies). Every call is recorded in llm_calls.
//
//   npm run enrich:companies -- --limit 10

import type { CompanyFacts } from "../src/lib/companies/describe.ts";
import { mapLimited } from "../src/lib/limiter.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";
import { describeCompany } from "./pipeline/describeCompany.ts";

const args = process.argv.slice(2);
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : null;
const onlySlug = args.includes("--slug") ? args[args.indexOf("--slug") + 1] : null;

const env = loadJobEnv();
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY missing in .env.local");
const db = serviceClient(env);

const { data: settings } = await db.from("settings").select("hyphen_allowlist").limit(1).maybeSingle();
const allowlist: string[] = settings?.hyphen_allowlist ?? [];

let query = db
  .from("companies")
  .select("id, slug, name, pitchbook_name, hq_location, country, pitchbook_industry, valuation_usd_m, website")
  .eq("description_status", "missing")
  .order("valuation_usd_m", { ascending: false, nullsFirst: false });
if (onlySlug) query = query.eq("slug", onlySlug);
const { data: todo, error } = await query;
if (error) throw new Error(error.message);
const queue = limit ? (todo ?? []).slice(0, limit) : (todo ?? []);
console.log(`[enrich] ${queue.length} of ${todo?.length ?? 0} companies without a description`);

let flagged = 0;
await mapLimited(
  queue,
  async (c) => {
    const facts: CompanyFacts = {
      name: c.name, pitchbookName: c.pitchbook_name, hq: c.hq_location, country: c.country,
      industry: c.pitchbook_industry, valuationUsdM: c.valuation_usd_m,
    };
    try {
      const { card, problems } = await describeCompany(db, { runId: null, stage: "enrich", facts, allowedNames: allowlist });
      const unsure = card.identity_confidence !== "high";
      if (unsure) flagged++;
      const { error: upErr } = await db
        .from("companies")
        .update({
          what_they_do: card.what_they_do,
          how_it_works: card.how_it_works,
          category: card.category,
          ...(c.website ? {} : { website: /^https?:\/\//.test(card.website) ? card.website : null }),
          description_status: "ai",
          identity_flag: unsure ? `${card.identity_confidence}: ${card.identity_note}`.slice(0, 400) : null,
        })
        .eq("id", c.id);
      if (upErr) throw new Error(upErr.message);
      console.log(`[enrich] ${unsure ? "FLAG" : "ok  "} ${c.name.padEnd(32)} ${card.category.padEnd(28)} ${problems.length ? `(left: ${problems.join("; ")})` : ""}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.log(`[enrich] FAIL ${c.name}: ${message}`);
      await db.from("dead_letters").insert({ stage: "enrich_company", payload: { company_id: c.id, name: c.name }, error: message.slice(0, 2000) });
    }
  },
  { concurrency: 3 },
);

console.log(`[enrich] done: ${queue.length} processed, ${flagged} flagged (costs in llm_calls, stages enrich_research and enrich_format)`);
process.exit(0);
