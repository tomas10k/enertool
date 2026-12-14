import type { SupabaseClient } from "@supabase/supabase-js";
import { pacificNow } from "../../src/lib/runGuard.ts";
import type { ReaderProfile } from "../../src/lib/digest/prompt.ts";
import { digestMarkdown } from "../../src/lib/digest/render.ts";
import type { Candidate, DigestContent, Episode, ListSection, WriterOutput } from "../../src/lib/digest/types.ts";
import { LIST_SECTIONS } from "../../src/lib/digest/types.ts";
import { WEEKLY_PROMPT_VERSION, weeklyOutputSchema, weeklySystem, weeklyUserPrompt, type WeekBrief, type WeeklyInputs } from "../../src/lib/digest/weekly.ts";
import { assembleWeekly, checkWeekly, weekendAsDaily } from "../../src/lib/digest/weeklyCheck.ts";
import { loadDailyInputs, writeStructured } from "./digest.ts";
import { loadDigestSettings, loadTrackedCompanies } from "./digestInputs.ts";
import type { Publishable } from "./publish.ts";
import type { RoutingRow } from "./stories.ts";
import { loadWeekStories } from "./weeklyStories.ts";

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface WeeklyBuilt extends Publishable {
  /** The weekend picks in the daily shape, for the story log after the send. */
  weekendLog: { out: WriterOutput; candidates: Candidate[]; routing: RoutingRow[] } | null;
}

/** The week's podcast episodes (every show, weekly ones included), newest first. */
async function loadWeekEpisodes(db: SupabaseClient, since: string): Promise<Episode[]> {
  const { data } = await db
    .from("items")
    .select("title, excerpt, canonical_url, sources!inner(name, is_podcast)")
    .eq("sources.is_podcast", true)
    .gte("created_at", since)
    .not("canonical_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(60);
  type Row = { title: string; excerpt: string | null; canonical_url: string; sources: { name: string } };
  return ((data ?? []) as unknown as Row[]).map((r, i) => ({ n: i + 1, title: r.title, show: r.sources.name, url: r.canonical_url, about: (r.excerpt ?? "").slice(0, 240) }));
}

/**
 * The Sunday roundup for the week before `weekOf` (a PT date). Null when the week had fewer
 * than 2 dailies. `weekend`: also pick up news since Friday's brief (run ingest first).
 */
export async function buildWeeklyDigest(db: SupabaseClient, runId: string | null, weekOf: string, site: string, opts: { weekend?: boolean } = {}): Promise<WeeklyBuilt | null> {
  const from = addDays(weekOf, -6); // Monday
  const { data } = await db.from("digests").select("content, created_at").eq("kind", "daily").gte("digest_date", addDays(weekOf, -7)).lt("digest_date", weekOf).not("content", "is", null).order("digest_date");
  const rows = (data ?? []) as { content: DigestContent; created_at: string }[];
  if (rows.length < 2) return null;
  const briefs: WeekBrief[] = rows.map(({ content: d }) => ({
    date: d.date,
    today: d.today,
    sections: Object.fromEntries(d.sections.filter((s) => s.synthesis && (LIST_SECTIONS as readonly string[]).includes(s.key)).map((s) => [s.key as ListSection, s.synthesis!])),
  }));

  const [settings, companies, stories, episodes] = await Promise.all([loadDigestSettings(db), loadTrackedCompanies(db), loadWeekStories(db, from, weekOf), loadWeekEpisodes(db, `${from}T00:00:00Z`)]);

  // News since Friday's brief, run through the same shortlist and story log as a daily.
  let weekend: Candidate[] = [];
  let routing: RoutingRow[] = [];
  let cost = 0;
  if (opts.weekend) {
    const lastBrief = new Date(rows.at(-1)!.created_at);
    const loaded = await loadDailyInputs(db, runId, pacificNow(), undefined, lastBrief).catch((err) => {
      console.error("[weekly] weekend news failed:", err instanceof Error ? err.message : err);
      return null;
    });
    if (loaded) {
      weekend = loaded.inputs.candidates;
      routing = loaded.inputs.routing ?? [];
      cost += loaded.cost;
    }
  }

  const inputs: WeeklyInputs = { weekOf, briefs, stories, weekend, episodes };
  const system = weeklySystem(settings.reader_profile as ReaderProfile);
  const allowed = [...settings.hyphen_allowlist, ...companies.map((c) => c.name)];
  const run = (feedback?: string) => writeStructured(db, runId, { schema: weeklyOutputSchema, system, user: weeklyUserPrompt(inputs, feedback), stage: "weekly", promptVersion: WEEKLY_PROMPT_VERSION });

  // A draft cut off at the token limit throws; try once more before giving up.
  const first = await run().catch(() => run("Your previous draft was cut off before it finished. Keep the same structure; keep every part within its length."));
  let out = first.out;
  cost += first.cost;
  let problems = checkWeekly(out, inputs, allowed);
  if (problems.length) {
    const retry = await run(problems.map((p) => `- ${p}`).join("\n")).catch(() => null);
    if (retry) {
      cost += retry.cost;
      const retryProblems = checkWeekly(retry.out, inputs, allowed);
      if (retryProblems.length <= problems.length) {
        out = retry.out;
        problems = retryProblems;
      }
    }
  }
  const content = assembleWeekly(out, inputs, problems.length ? `Quality check flagged ${problems.length} issue(s) after one retry; review in Admin, Digests.` : null);
  return {
    content,
    markdown: digestMarkdown(content, site),
    problems,
    candidates: stories.length + weekend.length,
    costUsd: Math.round(cost * 1e4) / 1e4,
    weekendLog: out.weekend.length ? { out: weekendAsDaily(out, weekend), candidates: weekend, routing } : null,
  };
}
