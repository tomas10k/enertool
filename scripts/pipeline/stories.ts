import type { SupabaseClient } from "@supabase/supabase-js";
import { SORT_LIMITS } from "../../src/config/ingest.ts";
import type { Candidate, WriterOutput } from "../../src/lib/digest/types.ts";
import { mapLimited } from "../../src/lib/limiter.ts";
import { entityKeys, possibleMatches, type LoggedStory } from "../../src/lib/stories/match.ts";
import { appendRead, pruneCutoff, routeFor, THRESHOLDS, type Route } from "../../src/lib/stories/route.ts";
import { judgeArticle, storyClient } from "./storyJev.ts";

// The 7 day story log. Before writing: classifyAgainstLog drops repeats and routes
// follow ups. After the send: logDigest records what the reader read and the
// coverage, then prunes stories not seen for 7 days.

export interface RoutingRow {
  itemId: string;
  n: number;
  title: string;
  outlet: string;
  storyId: string | null;
  storyTitle: string | null;
  /** "used": the same item was in an earlier digest (dropped without asking Jev). */
  route: Route | "used";
  pieceType: string | null;
  depth: number | null;
  pMatch: number | null;
  pNewFact: number | null;
  pDecision: number | null;
}

export interface StoryStats {
  checked: number;
  jevCalls: number;
  routes: Record<string, number>;
  logged?: number;
  newStories?: number;
  pruned?: number;
  costUsd: number;
  error?: string;
}

const article = (c: Candidate) => ({ title: c.title, excerpt: c.excerpt, source: c.source, language: c.language });

/** Stories the reader read before `date`, still in the 7 day window. */
export async function loadLog(db: SupabaseClient, date: string): Promise<LoggedStory[]> {
  const { data, error } = await db.from("stories").select("id, title, summary, keys").gte("last_seen", pruneCutoff(date)).lt("first_seen", date).limit(2000);
  if (error) throw new Error(`story log: ${error.message}`);
  return (data ?? []) as LoggedStory[];
}

async function usedBefore(db: SupabaseClient, date: string, itemIds: string[]): Promise<Set<string>> {
  const used = new Set<string>();
  for (let i = 0; i < itemIds.length; i += 200) {
    const { data } = await db.from("story_items").select("item_id").eq("used", true).lt("digest_date", date).in("item_id", itemIds.slice(i, i + 200));
    for (const r of data ?? []) used.add((r as { item_id: string }).item_id);
  }
  return used;
}

/** Drops repeats and annotates follow ups. Without a Jev key every candidate stays new. */
export async function classifyAgainstLog(
  db: SupabaseClient,
  runId: string | null,
  date: string,
  candidates: Candidate[],
  apiKey: string | undefined,
): Promise<{ candidates: Candidate[]; routing: RoutingRow[]; stats: StoryStats }> {
  const stats: StoryStats = { checked: candidates.length, jevCalls: 0, routes: {}, costUsd: 0 };
  const [log, used] = await Promise.all([loadLog(db, date), usedBefore(db, date, candidates.map((c) => c.itemId))]);
  const client = apiKey ? storyClient(apiKey) : null;
  const routing: RoutingRow[] = [];
  const kept: Candidate[] = [];

  await mapLimited(
    candidates,
    async (c) => {
      const row: RoutingRow = { itemId: c.itemId, n: c.n, title: c.title, outlet: c.source, storyId: null, storyTitle: null, route: "new", pieceType: null, depth: null, pMatch: null, pNewFact: null, pDecision: null };
      const known = used.has(c.itemId) ? [] : possibleMatches(article(c), log);
      if (used.has(c.itemId)) row.route = "used";
      else if (known.length && client) {
        try {
          const r = await judgeArticle(client, db, runId, article(c), known);
          stats.jevCalls += r.story ? 2 : 1;
          stats.costUsd += r.cost;
          Object.assign(row, { pieceType: r.judgment.pieceType, depth: r.judgment.depth, pMatch: r.judgment.pMatch, pNewFact: r.judgment.pNewFact, pDecision: r.judgment.pDecision });
          row.route = routeFor(r.judgment);
          if (r.story) Object.assign(row, { storyId: r.story.id, storyTitle: r.story.title });
          if (r.story && row.route !== "repeat") kept.push({ ...c, route: row.route as Candidate["route"], alreadyRead: r.story.summary.slice(-900), storyId: r.story.id });
        } catch {
          row.route = "new"; // a failed judgment never hides a story
          kept.push(c);
        }
      } else kept.push(c);
      if (row.route === "new" && !kept.some((k) => k.n === c.n)) kept.push(c);
      routing.push(row);
      stats.routes[row.route] = (stats.routes[row.route] ?? 0) + 1;
    },
    { concurrency: SORT_LIMITS.concurrency, perSecond: SORT_LIMITS.requestsPerSecond },
  );
  stats.costUsd = Math.round(stats.costUsd * 1e6) / 1e6;
  kept.sort((a, b) => a.n - b.n);
  routing.sort((a, b) => a.n - b.n);
  return { candidates: kept, routing, stats };
}

/** What the digest showed, by candidate number. */
function shown(out: WriterOutput): Map<number, { kind: "item" | "developing" | "read"; text: string; headline?: string; section?: string }> {
  const m = new Map<number, { kind: "item" | "developing" | "read"; text: string; headline?: string; section?: string }>();
  // The reader read one line per story (write-v10), so the line is both headline and text.
  for (const [section, sec] of Object.entries(out.sections)) for (const it of sec.items) if (!m.has(it.item)) m.set(it.item, { kind: "item", text: it.line, headline: it.line, section });
  for (const r of out.still_developing ?? []) if (!m.has(r.item)) m.set(r.item, { kind: "developing", text: r.line });
  for (const r of out.worth_reading ?? []) if (!m.has(r.item)) m.set(r.item, { kind: "read", text: `Worth the read: ${r.line}` });
  return m;
}

/** After the send: record what the reader read and the coverage, then prune. Never throws past the caller's catch. */
export async function logDigest(
  db: SupabaseClient,
  opts: { runId: string | null; date: string; out: WriterOutput; candidates: Candidate[]; routing: RoutingRow[]; apiKey: string | undefined },
): Promise<StoryStats> {
  const stats: StoryStats = { checked: 0, jevCalls: 0, routes: {}, logged: 0, newStories: 0, pruned: 0, costUsd: 0 };
  const { date } = opts;
  const byN = new Map(opts.candidates.map((c) => [c.n, c]));
  const show = shown(opts.out);
  const summaries = new Map<string, string>();
  const touched = new Set<string>();

  const loadSummary = async (id: string) => {
    if (!summaries.has(id)) {
      const { data } = await db.from("stories").select("summary").eq("id", id).maybeSingle();
      summaries.set(id, (data as { summary: string } | null)?.summary ?? "");
    }
    return summaries.get(id)!;
  };
  const addItem = async (row: Record<string, unknown>) => {
    const { error } = await db.from("story_items").upsert({ digest_date: date, ...row }, { onConflict: "item_id", ignoreDuplicates: true });
    if (!error) stats.logged!++;
  };

  // 1. Known stories: repeats (coverage) and follow ups (read or not).
  for (const r of opts.routing) {
    if (!r.storyId || r.route === "used" || r.route === "new") continue;
    const c = byN.get(r.n);
    const s = show.get(r.n);
    await addItem({ story_id: r.storyId, item_id: r.itemId, role: r.route, piece_type: r.pieceType, depth: r.depth, p_match: r.pMatch, p_new_fact: r.pNewFact, p_decision: r.pDecision, outlet: r.outlet, used: Boolean(s && c), headline: s?.headline ?? null, line: s?.text ?? null });
    touched.add(r.storyId);
    if (s) summaries.set(r.storyId, appendRead(await loadSummary(r.storyId), date, s.text));
  }

  // 2. New stories the digest showed.
  const today: LoggedStory[] = [];
  const storyOfN = new Map<number, string>(); // shown item -> its story
  for (const c of opts.candidates) if (c.storyId) storyOfN.set(c.n, c.storyId);
  for (const [n, s] of show) {
    const c = byN.get(n);
    if (!c || c.storyId || s.kind !== "item") continue;
    const summary = `${date}: ${s.text}`;
    const { data, error } = await db
      .from("stories")
      .insert({ title: s.headline ?? c.title, summary, keys: entityKeys(`${s.headline ?? ""} ${s.text} ${c.title} ${c.excerpt}`), section: s.section ?? c.section, first_seen: date, last_seen: date })
      .select("id, title, summary, keys")
      .single();
    if (error || !data) continue;
    stats.newStories!++;
    today.push(data as LoggedStory);
    storyOfN.set(n, data.id);
    await addItem({ story_id: data.id, item_id: c.itemId, role: "new", outlet: c.source, used: true, headline: s.headline ?? null, line: s.text });
  }

  // 2b. Candidates the writer collapsed into a shown item (`also`): other outlets on that story.
  const collapsed = new Set<number>();
  for (const sec of Object.values(opts.out.sections)) {
    for (const it of sec.items) {
      const storyId = storyOfN.get(it.item);
      for (const a of it.also ?? []) {
        const c = byN.get(a);
        if (!c || show.has(a)) continue;
        collapsed.add(a);
        if (storyId) await addItem({ story_id: storyId, item_id: c.itemId, role: "repeat", outlet: c.source, used: false });
      }
    }
  }

  // 3. Other outlets on today's new stories (coverage, and analysis for Sunday). Never shown.
  const client = opts.apiKey ? storyClient(opts.apiKey) : null;
  const rest = opts.candidates.filter((c) => !c.storyId && !show.has(c.n) && !collapsed.has(c.n));
  if (client && today.length) {
    await mapLimited(
      rest,
      async (c) => {
        const known = possibleMatches(article(c), today);
        if (!known.length) return;
        try {
          const r = await judgeArticle(client, db, opts.runId, article(c), known, false);
          stats.jevCalls++;
          stats.costUsd += r.cost;
          if (!r.story) return;
          const isRead = (r.judgment.pieceType === "analysis" || r.judgment.pieceType === "opinion") && r.judgment.depth >= THRESHOLDS.readDepth;
          await addItem({ story_id: r.story.id, item_id: c.itemId, role: isRead ? "read" : "repeat", piece_type: r.judgment.pieceType, depth: r.judgment.depth, p_match: r.judgment.pMatch, outlet: c.source, used: false });
        } catch {
          // coverage only; skip on failure
        }
      },
      { concurrency: SORT_LIMITS.concurrency, perSecond: SORT_LIMITS.requestsPerSecond },
    );
  }

  // 4. Known stories seen today stay alive; the reader's record grows.
  for (const id of touched) {
    const patch: Record<string, unknown> = { last_seen: date };
    if (summaries.has(id)) patch.summary = summaries.get(id);
    await db.from("stories").update(patch).eq("id", id);
  }

  // 5. Rolling 7 days.
  const { count } = await db.from("stories").delete({ count: "exact" }).lt("last_seen", pruneCutoff(date));
  stats.pruned = count ?? 0;
  stats.costUsd = Math.round(stats.costUsd * 1e6) / 1e6;
  return stats;
}
