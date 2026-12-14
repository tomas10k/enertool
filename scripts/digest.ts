// Builds a digest by hand (the daily one normally runs inside run-daily.ts).
//
//   npm run digest -- --dry-run                build and check only (--out file.html writes the email)
//   npm run digest -- --sample                 build and email a [Sample]; nothing stored or published
//   npm run digest -- --send                   build, store, send and publish (skips if already sent)
//   npm run digest -- --replace                rebuild today's daily, overwrite the published copy and
//                                              email it as "[Updated]"; then rebuild the story log
//                                              (npm run stories:seed -- --reset)
//   npm run digest -- --date YYYY-MM-DD --republish
//                                              rebuild a past daily from what its run saw and overwrite the
//                                              published copy on /news; no email (also with --dry-run, --sample)
//   npm run digest -- --weekly [--week-of YYYY-MM-DD] [--sample|--send|--republish|--force] [--no-weekend]
//                                              the Sunday roundup; on schedule only on Sundays 8 to 11 PT.
//                                              It also picks up news since Friday's brief (ingest first:
//                                              npm run daily -- --force --no-digest); --no-weekend skips that
//                                              (--sample --republish: one build, emailed as a sample and stored)
//   npm run digest -- --weekly --check          print the Sunday guard (and set run=true|false for GitHub Actions)

import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { decideWeeklyRun, pacificNow } from "../src/lib/runGuard.ts";
import { buildDailyDigest, emailFor, sendEmail } from "./pipeline/digest.ts";
import { loadDigestSettings } from "./pipeline/digestInputs.ts";
import { publishDigest, TRIAL_UNTIL, type Publishable } from "./pipeline/publish.ts";
import { buildWeeklyDigest, type WeeklyBuilt } from "./pipeline/weekly.ts";
import { logDigest } from "./pipeline/stories.ts";
import type { BuiltDigest } from "./pipeline/digest.ts";
import { digestWordCount } from "../src/lib/digest/render.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "ANTHROPIC_API_KEY"]) if (!env[k]) throw new Error(`Missing ${k}`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const site = env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ? env.NEXT_PUBLIC_SITE_URL : "https://enertool.app";

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const mode = args.includes("--send") ? "send" : args.includes("--sample") ? "sample" : args.includes("--replace") ? "replace" : args.includes("--republish") ? "republish" : "dry";
const weekly = args.includes("--weekly");
const force = args.includes("--force") || env.FORCE === "true";
const outFile = opt("out");

// --date: rebuild that day as of the moment its stored daily was first written.
const pastDate = opt("date");
let asOf: Date | undefined;
if (pastDate) {
  if (mode === "send" || mode === "replace" || weekly) throw new Error("--date works with --dry-run, --sample or --republish (daily only)");
  const { data: row } = await db.from("digests").select("created_at").eq("kind", "daily").eq("digest_date", pastDate).maybeSingle();
  if (!row) throw new Error(`no stored daily for ${pastDate}`);
  asOf = new Date((row as { created_at: string }).created_at);
} else if (args.includes("--republish") && !weekly) throw new Error("--republish needs --date YYYY-MM-DD (or --weekly)");
const republish = mode === "republish" || (mode === "sample" && args.includes("--republish"));
const now = pacificNow(asOf);
const settings = await loadDigestSettings(db);
let digest: Publishable | null;
let daily: BuiltDigest | null = null;
let week: WeeklyBuilt | null = null;

if (weekly) {
  const weekOf = opt("week-of") ?? now.date;
  if (mode === "send" || args.includes("--check")) {
    const { data: sent } = await db.from("digests").select("id").eq("kind", "weekly").eq("digest_date", weekOf).not("sent_at", "is", null).maybeSingle();
    const decision = decideWeeklyRun({ now, force: force || Boolean(opt("week-of")), alreadySent: Boolean(sent) });
    console.log(`[weekly] ${weekOf}: ${decision.run ? "running" : "skipped"} (${decision.reason})`);
    if (args.includes("--check")) {
      // GitHub Actions: later steps (Sunday ingest, the send) run only when this says so.
      if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `run=${decision.run}\n`);
      process.exit(0);
    }
    if (!decision.run) process.exit(0);
  }
  // Weekend news only for this Sunday's roundup, never a rebuilt past week.
  week = await buildWeeklyDigest(db, null, weekOf, site, { weekend: !args.includes("--no-weekend") && !opt("week-of") });
  digest = week;
  if (!digest) {
    console.log("[weekly] fewer than 2 daily digests this week; nothing to write");
    process.exit(0);
  }
} else {
  const built = await buildDailyDigest(db, null, now, site, asOf);
  daily = built;
  digest = { ...built, candidates: built.candidates.length };
  // What the story log decided (dropped repeats, follow ups), for review before sending.
  for (const r of built.routing.filter((x) => x.route !== "new")) {
    const nums = r.pMatch !== null ? `  (match ${r.pMatch}, new ${r.pNewFact}, decision ${r.pDecision}, ${r.pieceType} ${r.depth})` : "";
    console.log(`[stories] ${r.route.padEnd(10)} ${r.outlet.slice(0, 24).padEnd(24)} ${r.title.slice(0, 70)}${r.storyTitle ? `  ->  ${r.storyTitle.slice(0, 50)}` : ""}${nums}`);
  }
  if (built.storyStats) console.log(`[stories] ${JSON.stringify(built.storyStats.routes)}, ${built.storyStats.jevCalls} Jev calls, $${built.storyStats.costUsd}`);
}

const c = digest.content;
const items = c.sections.reduce((n, s) => n + s.items.length, 0) + (c.reads?.length ?? 0) + (c.weekend?.length ?? 0);
console.log(`[digest] ${c.kind} ${c.date}: ${digest.candidates} inputs, ${items} items, ${digestWordCount(c)} words, ${digest.problems.length} problems, $${digest.costUsd}`);
for (const p of digest.problems) console.log(`[digest]   problem: ${p}`);
if (daily) {
  // Coverage: what was must cover, and what the writer collapsed or dropped (and why).
  const byN = new Map(daily.candidates.map((c) => [c.n, c]));
  const must = daily.candidates.filter((c) => c.mustCover).length;
  const also = Object.values(daily.out.sections).flatMap((s) => s.items).reduce((n, it) => n + it.also.length, 0);
  console.log(`[coverage] ${must} must cover; ${also} collapsed into other items; ${daily.out.dropped.length} dropped`);
  for (const d of daily.out.dropped) console.log(`[coverage]   dropped ${d.reason.padEnd(10)} ${byN.get(d.item)?.source.slice(0, 20).padEnd(20) ?? ""} ${byN.get(d.item)?.title.slice(0, 80) ?? d.item}`);
}

const email = emailFor(c, site, c.date < TRIAL_UNTIL, mode === "sample" ? "[Sample] " : mode === "replace" ? "[Updated] " : "");
if (outFile) writeFileSync(outFile, email.html);

if (mode === "sample") {
  if (!env.RESEND_API_KEY) throw new Error("Missing RESEND_API_KEY");
  const id = await sendEmail(env.RESEND_API_KEY, settings.digest_recipient, email.subject, email.html);
  console.log(`[digest] sample sent to the recipient (Resend id ${id.slice(0, 8)}…)`);
}
if (republish) {
  const { data: row, error } = await db
    .from("digests")
    .update({ markdown: digest.markdown, content: c, word_count: digestWordCount(c), check_report: { problems: digest.problems, candidates: digest.candidates, cost_usd: digest.costUsd, republished_at: new Date().toISOString() }, has_warning: digest.problems.length > 0 })
    .eq("user_id", settings.user_id)
    .eq("kind", c.kind)
    .eq("digest_date", c.date)
    .select("id")
    .maybeSingle();
  if (error || !row) throw new Error(`no stored ${c.kind} for ${c.date} to republish${error ? `: ${error.message}` : ""}`);
  console.log(`[digest] republished the ${c.kind} for ${c.date} on /news (no email)${weekly ? "" : "; rebuild the story log after: npm run stories:seed -- --reset"}`);
}
if (mode === "replace") {
  if (weekly) throw new Error("--replace is for the daily digest");
  if (!env.RESEND_API_KEY) throw new Error("Missing RESEND_API_KEY");
  const { data: row, error } = await db
    .from("digests")
    .update({ markdown: digest.markdown, content: c, word_count: digestWordCount(c), check_report: { problems: digest.problems, candidates: digest.candidates, cost_usd: digest.costUsd, replaced_at: new Date().toISOString() }, has_warning: digest.problems.length > 0 })
    .eq("user_id", settings.user_id)
    .eq("kind", "daily")
    .eq("digest_date", c.date)
    .select("id")
    .maybeSingle();
  if (error || !row) throw new Error(`no stored daily for ${c.date} to replace${error ? `: ${error.message}` : ""}`);
  const id = await sendEmail(env.RESEND_API_KEY, settings.digest_recipient, email.subject, email.html);
  await db.from("digests").update({ email_id: id }).eq("id", row.id);
  console.log(`[digest] replaced ${c.date} on /news and emailed "${email.subject}"`);
}
let sent = false;
if (mode === "send") {
  const status = await publishDigest(db, { resendKey: env.RESEND_API_KEY, userId: settings.user_id, recipient: settings.digest_recipient, site, digest });
  console.log(`[digest] ${status === "sent" ? "sent and published" : "already sent; not sending again"}`);
  sent = status === "sent";
  if (status === "sent" && daily) {
    const log = await logDigest(db, { runId: null, date: daily.content.date, out: daily.out, candidates: daily.candidates, routing: daily.routing, apiKey: env.TYPESAFE_API_KEY });
    console.log(`[stories] logged ${log.logged}, new stories ${log.newStories}, pruned ${log.pruned}`);
  }
}
// The weekend picks the reader just read: Monday skips them and treats news on them as follow ups.
if ((sent || republish) && week?.weekendLog) {
  const w = week.weekendLog;
  const log = await logDigest(db, { runId: null, date: c.date, out: w.out, candidates: w.candidates, routing: w.routing, apiKey: env.TYPESAFE_API_KEY });
  console.log(`[stories] weekend: logged ${log.logged}, new stories ${log.newStories}`);
}
process.exit(0);
