// Daily pipeline: ingest (Gmail + RSS), store (links, dedupe), sort (Jev), spot check,
// then the digest (select, extract, write, check, send, publish).
// Runs in GitHub Actions on a weekday morning schedule, or by hand:
//
//   npm run daily -- --force --limit 50          staged rollout (no digest on limited runs)
//   npm run daily -- --force --stage sort        only one stage (ingest | sort | extract | digest | deals | propose)
//   npm run daily -- --force --no-digest         everything except the digest
//   npm run daily -- --force --stage propose --dry-run   print what deals/propose would do, no writes

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { parseEnv, pipelineEnvSchema } from "../src/config/env.schema.ts";
import { pacificNow } from "../src/lib/runGuard.ts";
import { emptyStats, timed, type RunContext } from "./pipeline/context.ts";
import { ingestEmail } from "./pipeline/ingestEmail.ts";
import { ingestRss } from "./pipeline/ingestRss.ts";
import { buildDailyDigest, digestWordCount } from "./pipeline/digest.ts";
import { logDigest } from "./pipeline/stories.ts";
import { loadDigestSettings } from "./pipeline/digestInputs.ts";
import { publishDeals } from "./pipeline/deals.ts";
import { runExtraction } from "./pipeline/extract.ts";
import { proposeCompanies } from "./pipeline/propose.ts";
import { publishDigest } from "./pipeline/publish.ts";
import { finishRun, saveStats, startDailyRun } from "./pipeline/runs.ts";
import { sortItems } from "./pipeline/sort.ts";
import { spotCheck } from "./pipeline/spotCheck.ts";
import { storeCandidates } from "./pipeline/store.ts";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = parseEnv(pipelineEnvSchema, process.env);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const force = flag("force") || process.env.FORCE === "true";
const limitArg = option("limit") ?? process.env.LIMIT;
const limit = limitArg ? Number(limitArg) : null;
const stage = option("stage") ?? process.env.STAGE ?? "all";
const digestOn = !flag("no-digest") && process.env.DIGEST !== "skip";
const dryRun = flag("dry-run");
const site = env.NEXT_PUBLIC_SITE_URL.startsWith("https://") ? env.NEXT_PUBLIC_SITE_URL : "https://enertool.app";
const now = pacificNow();

const { runId, reason } = await startDailyRun(db, now, force);
console.log(`[daily] ${now.date} ${now.hour}:00 PT: ${runId ? "running" : "skipped"} (${reason})${limit ? `, limit ${limit}` : ""}`);
if (!runId) process.exit(0);

const ctx: RunContext = { db, env, runId, now, limit, stats: emptyStats() };
let failure: unknown = null;
try {
  if (stage === "all" || stage === "ingest") {
    const [email, rss] = await Promise.all([timed(ctx, "ingest_email", () => ingestEmail(ctx)), timed(ctx, "ingest_rss", () => ingestRss(ctx))]);
    await timed(ctx, "store", () => storeCandidates(ctx, [...email, ...rss]));
    await saveStats(db, runId, ctx.stats);
  }
  if (stage === "all" || stage === "sort") {
    await timed(ctx, "sort", () => sortItems(ctx));
    // Quality sample; a failure here never stops the digest.
    if (env.ANTHROPIC_API_KEY) {
      await timed(ctx, "spot_check", () => spotCheck(ctx)).catch((err) => console.error("[daily] spot check failed:", err instanceof Error ? err.message : err));
    }
    await saveStats(db, runId, ctx.stats);
  }
  if ((stage === "all" || stage === "extract") && env.ANTHROPIC_API_KEY && !limit && !dryRun) {
    ctx.stats.extract = await timed(ctx, "extract", () => runExtraction(db, runId, now.weekday)).catch((err) => {
      console.error("[daily] extract failed:", err instanceof Error ? err.message : err);
      return { extracted: 0, costUsd: 0 };
    });
    await saveStats(db, runId, ctx.stats);
  }
  if ((stage === "all" || stage === "digest") && digestOn && !limit && !dryRun) {
    await timed(ctx, "digest", async () => {
      if (!env.ANTHROPIC_API_KEY) throw new Error("Missing ANTHROPIC_API_KEY");
      const settings = await loadDigestSettings(db);
      const built = await buildDailyDigest(db, runId, now, site);
      const items = built.content.sections.reduce((n, sec) => n + sec.items.length, 0);
      const status = await publishDigest(db, {
        resendKey: env.RESEND_API_KEY,
        userId: settings.user_id,
        recipient: settings.digest_recipient,
        site,
        runId,
        digest: { ...built, candidates: built.candidates.length },
      });
      ctx.stats.digest = { status, items, words: digestWordCount(built.content), problems: built.problems.length, costUsd: built.costUsd };
      ctx.stats.stories = { classify: built.storyStats };
      // Story log: what the reader read today. Best effort; the email is already out.
      if (status === "sent") {
        await logDigest(db, { runId, date: built.content.date, out: built.out, candidates: built.candidates, routing: built.routing, apiKey: env.TYPESAFE_API_KEY })
          .then((log) => (ctx.stats.stories!.log = log))
          .catch((err) => (ctx.stats.stories!.error = err instanceof Error ? err.message : String(err)));
      }
      console.log(`[daily] digest ${status}: ${items} items, ${ctx.stats.digest.words} words, ${built.problems.length} problems, $${built.costUsd}`);
    });
  }
  // After the send: best effort, never fails the run (recorded in stats, shown in Health).
  if ((stage === "all" || stage === "deals" || stage === "propose") && !limit) {
    try {
      const r = await timed(ctx, "deals", () => publishDeals(db, { sinceDays: 3, dryRun }));
      ctx.stats.deals = { inserted: r.inserted.length, lastRounds: r.lastRounds };
    } catch (err) {
      ctx.stats.deals = { inserted: 0, lastRounds: 0, error: err instanceof Error ? err.message : String(err) };
    }
  }
  if ((stage === "all" || stage === "propose") && env.ANTHROPIC_API_KEY && !limit) {
    try {
      ctx.stats.propose = await timed(ctx, "propose", () => proposeCompanies(db, { runId, sinceDays: 3, dryRun }));
    } catch (err) {
      ctx.stats.propose = { proposed: [], failed: 0, error: err instanceof Error ? err.message : String(err) };
    }
  }
} catch (err) {
  failure = err;
  console.error("[daily] failed:", err instanceof Error ? err.message : err);
}
await finishRun(db, runId, ctx.stats, failure);

const s = ctx.stats;
console.log(
  `[daily] email stories ${s.email.stories}, unknown senders ${Object.keys(s.email.unknownSenders).length}; ` +
    `rss feeds ${Object.keys(s.rss.feeds).length} (${Object.keys(s.rss.errors).length} errors); ` +
    `stored ${s.store.inserted}/${s.store.candidates} (dupes ${s.store.duplicates}, unresolved ${s.store.unresolved}, failed links ${s.store.failedLinks}); ` +
    `labeled ${s.sort.labeled}/${s.sort.pending} (failed ${s.sort.failed}) on ${s.sort.model ?? "n/a"}, Jev $${s.sort.costUsd.toFixed(6)}`,
);
process.exit(failure ? 1 : 0);
