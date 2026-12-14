import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MODELS } from "../../src/config/models.ts";
import { checkDigest } from "../../src/lib/digest/check.ts";
import { digestEmailHtml, digestSubject } from "../../src/lib/digest/email.ts";
import {
  WRITE_PROMPT_VERSION,
  writerSystem,
  writerUserPrompt,
  type ReaderProfile,
} from "../../src/lib/digest/prompt.ts";
import {
  assembleDigest,
  digestMarkdown,
  digestWordCount,
} from "../../src/lib/digest/render.ts";
import { fxFlags, shortlist } from "../../src/lib/digest/select.ts";
import {
  writerOutputSchema,
  type Candidate,
  type DigestContent,
  type Episode,
  type WriterOutput,
} from "../../src/lib/digest/types.ts";
import type { PacificNow } from "../../src/lib/runGuard.ts";
import { anthropic, recordCall, stopStatus } from "../lib/claude.ts";
import {
  loadDigestSettings,
  loadEpisodes,
  loadFxRows,
  loadRawCandidates,
  loadTrackedCompanies,
} from "./digestInputs.ts";
import { runExtraction } from "./extract.ts";
import {
  classifyAgainstLog,
  type RoutingRow,
  type StoryStats,
} from "./stories.ts";

/** Attach stored deal facts (stage 3, scripts/pipeline/extract.ts) to the candidates the writer sees. */
async function attachExtractions(
  db: SupabaseClient,
  candidates: Candidate[],
): Promise<void> {
  const ids = candidates.map((c) => c.itemId);
  const byId = new Map<string, Candidate["extraction"]>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db
      .from("item_extractions")
      .select(
        "item_id, kind, company, amount_usd, round, investors, buyer, deal_type, mw, technology, key_facts",
      )
      .in("item_id", ids.slice(i, i + 200));
    for (const r of data ?? []) {
      const { item_id, ...facts } = r as { item_id: string } & Record<
        string,
        unknown
      >;
      byId.set(
        item_id,
        Object.fromEntries(
          Object.entries(facts).filter(
            ([, v]) => v !== null && !(Array.isArray(v) && !v.length),
          ),
        ) as Candidate["extraction"],
      );
    }
  }
  for (const c of candidates) {
    const x = byId.get(c.itemId);
    if (x && Object.keys(x).length) c.extraction = x;
  }
}

/** Stage 4 Write (Sonnet, structured output, server side refusal fallback). Shared by daily and weekly. */
export async function writeStructured<S extends z.ZodType>(
  db: SupabaseClient,
  runId: string | null,
  opts: {
    schema: S;
    system: string;
    user: string;
    stage: string;
    promptVersion: string;
  },
): Promise<{ out: z.infer<S>; cost: number }> {
  const started = Date.now();
  // 21000 is the SDK's ceiling for a non streaming call; the list format with thinking can use 16000.
  const res = await anthropic()
    .beta.messages.parse({
      model: MODELS.write.id,
      max_tokens: 21000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        format: betaZodOutputFormat(opts.schema),
        effort: "medium",
      },
      system: [
        {
          type: "text",
          text: opts.system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: opts.user }],
    })
    .catch(async (err: unknown) => {
      // A response cut off at max_tokens fails JSON parsing inside the SDK: record it, then rethrow.
      const message = err instanceof Error ? err.message : String(err);
      await recordCall(db, {
        runId,
        stage: opts.stage,
        model: MODELS.write.id,
        promptVersion: opts.promptVersion,
        usage: null,
        status: /parse structured output/i.test(message)
          ? "incomplete"
          : "error",
        latencyMs: Date.now() - started,
        error: message.slice(0, 500),
      });
      throw err;
    });
  const status = stopStatus(res.stop_reason);
  const cost = await recordCall(db, {
    runId,
    stage: opts.stage,
    model: res.model,
    promptVersion: opts.promptVersion,
    usage: res.usage,
    status,
    latencyMs: Date.now() - started,
  });
  if (status !== "ok" || !res.parsed_output)
    throw new Error(`${opts.stage} stopped: ${res.stop_reason}`);
  return { out: res.parsed_output as z.infer<S>, cost };
}

export interface BuiltDigest {
  content: DigestContent;
  markdown: string;
  problems: string[];
  candidates: Candidate[];
  costUsd: number;
  /** For the story log after the send (scripts/pipeline/stories.ts logDigest). */
  out: WriterOutput;
  routing: RoutingRow[];
  storyStats: StoryStats | null;
}

/** What the writer sees for one day; saved as a golden day so prompt changes can be replayed. */
export interface DailyInputs {
  date: string;
  weekday: number;
  settings: Awaited<ReturnType<typeof loadDigestSettings>>;
  companies: { slug: string; name: string }[];
  candidates: Candidate[];
  episodes: Episode[];
  fx: string[];
  /** Story log decisions for the shortlist (absent in golden days saved before write-v8). */
  routing?: RoutingRow[];
  storyStats?: StoryStats;
}

/** `asOf`: rebuild a past day from the items and episodes its run saw (extraction is skipped). */
export async function loadDailyInputs(
  db: SupabaseClient,
  runId: string | null,
  now: PacificNow,
  asOf?: Date,
  from?: Date,
): Promise<{ inputs: DailyInputs; cost: number }> {
  const [settings, raw, companies, episodes, fxRows] = await Promise.all([
    loadDigestSettings(db),
    loadRawCandidates(db, now.weekday, asOf, from),
    loadTrackedCompanies(db),
    loadEpisodes(db, now.date, asOf),
    loadFxRows(db),
  ]);
  const shortlisted = shortlist(raw, companies, settings.watchlist);
  // Idempotent: the daily run's extract stage normally did this already.
  // A failed extraction only means fewer deal facts for the writer; it never stops the digest.
  const { costUsd: cost } = asOf
    ? { costUsd: 0 }
    : await runExtraction(db, runId, now.weekday).catch(() => ({ costUsd: 0 }));
  await attachExtractions(db, shortlisted);
  // Story log: drop what the reader already read, route follow ups. A failure keeps every story.
  const story = await classifyAgainstLog(
    db,
    runId,
    now.date,
    shortlisted,
    process.env.TYPESAFE_API_KEY,
  ).catch((err) => {
    console.error(
      "[digest] story log check failed:",
      err instanceof Error ? err.message : err,
    );
    return {
      candidates: shortlisted,
      routing: [] as RoutingRow[],
      stats: {
        checked: 0,
        jevCalls: 0,
        routes: {},
        costUsd: 0,
        error: String(err),
      } as StoryStats,
    };
  });
  const candidates = story.candidates;
  return {
    inputs: {
      date: now.date,
      weekday: now.weekday,
      settings,
      companies,
      candidates,
      episodes,
      fx: fxFlags(fxRows),
      routing: story.routing,
      storyStats: story.stats,
    },
    cost: cost + story.stats.costUsd,
  };
}

export async function composeDailyDigest(
  db: SupabaseClient,
  runId: string | null,
  inputs: DailyInputs,
  site: string,
): Promise<BuiltDigest> {
  const { settings, companies, candidates, episodes } = inputs;
  const system = writerSystem(settings.reader_profile as ReaderProfile);
  const base = {
    date: inputs.date,
    coversWeekend: inputs.weekday === 1,
    candidates,
    episodes,
    fx: inputs.fx,
  };
  const allowed = [
    ...settings.hyphen_allowlist,
    ...companies.map((c) => c.name),
  ];
  const slugs = new Set(companies.map((c) => c.slug));
  const run = (feedback?: string) =>
    writeStructured(db, runId, {
      schema: writerOutputSchema,
      system,
      user: writerUserPrompt({ ...base, feedback }),
      stage: "write",
      promptVersion: WRITE_PROMPT_VERSION,
    });

  // A draft cut off by the token ceiling is retried once with a request to stay concise.
  const first = await run().catch(() =>
    run(
      "- Your previous draft was cut off before it finished. Keep every line to the title, keep paragraphs within their word ranges, and finish the JSON.",
    ),
  );
  let out: WriterOutput = first.out;
  let cost = first.cost;
  let problems = checkDigest(out, candidates, allowed, slugs, episodes.length);
  if (problems.length) {
    const retry = await run(problems.map((p) => `- ${p}`).join("\n")).catch(
      () => null,
    );
    if (retry) {
      cost += retry.cost;
      const retryProblems = checkDigest(
        retry.out,
        candidates,
        allowed,
        slugs,
        episodes.length,
      );
      // A rewrite can fix some issues and add others: keep whichever draft is cleaner.
      if (retryProblems.length <= problems.length) {
        out = retry.out;
        problems = retryProblems;
      }
    }
  }

  const content = assembleDigest({
    date: inputs.date,
    out,
    candidates,
    episodes,
    companies: new Map(companies.map((c) => [c.slug, c.name])),
    warning: problems.length
      ? `Quality check flagged ${problems.length} issue(s) after one retry; review in Admin, Digests.`
      : null,
  });
  return {
    content,
    markdown: digestMarkdown(content, site),
    problems,
    candidates,
    costUsd: Math.round(cost * 1e4) / 1e4,
    out,
    routing: inputs.routing ?? [],
    storyStats: inputs.storyStats ?? null,
  };
}

export async function buildDailyDigest(
  db: SupabaseClient,
  runId: string | null,
  now: PacificNow,
  site: string,
  asOf?: Date,
): Promise<BuiltDigest> {
  const { inputs, cost } = await loadDailyInputs(db, runId, now, asOf);
  const built = await composeDailyDigest(db, runId, inputs, site);
  return { ...built, costUsd: Math.round((built.costUsd + cost) * 1e4) / 1e4 };
}

export async function sendEmail(
  apiKey: string,
  to: string,
  subject: string,
  html: string,
): Promise<string> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: "Enertool <news@enertool.app>",
      to: [to],
      subject,
      html,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
  };
  if (!res.ok || !json.id)
    throw new Error(`Resend ${res.status}: ${json.message ?? "unknown error"}`);
  return json.id;
}

export function emailFor(
  d: DigestContent,
  site: string,
  trial: boolean,
  subjectPrefix = "",
) {
  return {
    subject: `${subjectPrefix}${digestSubject(d, trial)}`,
    html: digestEmailHtml(d, site),
  };
}

export { digestWordCount };
