// Golden day eval (spec section 11): run before any prompt or model change.
//
//   npm run golden -- --save [--note "why this day"]   snapshot today's writer inputs and digest
//   npm run golden -- --run [YYYY-MM-DD]               rewrite a saved day with the current prompt
//                                                      and print it beside the saved version
// --run writes nothing but llm_calls; nothing is sent.

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { digestWordCount } from "../src/lib/digest/render.ts";
import type { DigestContent } from "../src/lib/digest/types.ts";
import { pacificNow } from "../src/lib/runGuard.ts";
import { composeDailyDigest, loadDailyInputs, type DailyInputs } from "./pipeline/digest.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const args = process.argv.slice(2);
const site = "https://enertool.app";

function outline(d: DigestContent | null): string[] {
  if (!d) return ["(none)"];
  return [`Today: ${d.today.slice(0, 160)}…`, ...d.sections.flatMap((s) => [`${s.title}:`, ...s.items.map((i) => `  · ${i.headline}`)])];
}

if (args.includes("--save")) {
  const now = pacificNow();
  const { inputs } = await loadDailyInputs(db, null, now);
  const { data: stored } = await db.from("digests").select("content").eq("kind", "daily").eq("digest_date", now.date).maybeSingle();
  const note = args.includes("--note") ? args[args.indexOf("--note") + 1] : null;
  const { error } = await db.from("golden_days").upsert({ day: now.date, input: inputs, digest: stored?.content ?? null, note });
  if (error) throw new Error(error.message);
  console.log(`[golden] saved ${now.date}: ${inputs.candidates.length} candidates${stored ? ", with its digest" : ""}`);
} else if (args.includes("--run")) {
  const day = args[args.indexOf("--run") + 1]?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0];
  const q = db.from("golden_days").select("day, input, digest, note").order("day", { ascending: false }).limit(1);
  const { data } = day ? await db.from("golden_days").select("day, input, digest, note").eq("day", day).limit(1) : await q;
  const g = data?.[0] as { day: string; input: DailyInputs; digest: DigestContent | null; note: string | null } | undefined;
  if (!g) throw new Error("No golden day saved. Run npm run golden -- --save first.");
  const built = await composeDailyDigest(db, null, g.input, site);
  const saved = outline(g.digest);
  const fresh = outline(built.content);
  console.log(`[golden] ${g.day}${g.note ? ` (${g.note})` : ""}: saved ${g.digest ? digestWordCount(g.digest) : 0} words, new ${digestWordCount(built.content)} words, ${built.problems.length} problems, $${built.costUsd}`);
  for (const p of built.problems) console.log(`  problem: ${p}`);
  console.log("\n--- saved ---\n" + saved.join("\n") + "\n\n--- current prompt ---\n" + fresh.join("\n"));
} else {
  console.log("Usage: npm run golden -- --save | --run [YYYY-MM-DD]");
}
process.exit(0);
