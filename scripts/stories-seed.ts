// Builds the story log from daily digests already sent (launch, or after a reset).
//
//   npm run stories:seed                          last 7 days of dailies, through today
//   npm run stories:seed -- --until 2026-11-24    only dailies before that date
//   npm run stories:seed -- --reset               empty the log first
//
// Each digest item is matched (Jev) against stories from earlier days: a match
// extends that story, anything else opens a new one. Everything here was shown.

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { DigestContent } from "../src/lib/digest/types.ts";
import { pacificNow } from "../src/lib/runGuard.ts";
import { entityKeys, possibleMatches } from "../src/lib/stories/match.ts";
import { appendRead, LOG_DAYS, routeFor } from "../src/lib/stories/route.ts";
import { loadLog } from "./pipeline/stories.ts";
import { judgeArticle, storyClient } from "./pipeline/storyJev.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "TYPESAFE_API_KEY"]) if (!env[k]) throw new Error(`Missing ${k}`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const client = storyClient(env.TYPESAFE_API_KEY!);

const args = process.argv.slice(2);
const opt = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const until = opt("until") ?? addDays(pacificNow().date, 1);

if (args.includes("--reset")) {
  const { count } = await db.from("stories").delete({ count: "exact" }).gte("first_seen", "2000-01-01");
  console.log(`[seed] reset: deleted ${count ?? 0} stories`);
}

const { data: digests } = await db
  .from("digests")
  .select("digest_date, content")
  .eq("kind", "daily")
  .gte("digest_date", addDays(until, -LOG_DAYS))
  .lt("digest_date", until)
  .not("sent_at", "is", null)
  .order("digest_date");

for (const d of (digests ?? []) as { digest_date: string; content: DigestContent | null }[]) {
  if (!d.content) continue;
  const date = d.digest_date;
  const shown = [
    ...d.content.sections.flatMap((s) => s.items.map((i) => ({ section: s.key as string, headline: i.headline, text: `${i.headline}. ${i.summary}`, source: i.source, url: i.url }))),
    ...(d.content.developing ?? []).map((x) => ({ section: null, headline: x.line, text: x.line, source: x.source, url: x.url })),
  ];
  const { data: items } = await db.from("items").select("id, canonical_url, language").in("canonical_url", shown.map((s) => s.url));
  const byUrl = new Map(((items ?? []) as { id: string; canonical_url: string; language: "en" | "es" }[]).map((i) => [i.canonical_url, i]));
  const log = await loadLog(db, date);
  let opened = 0;
  let extended = 0;

  for (const s of shown) {
    const item = byUrl.get(s.url);
    if (!item) continue;
    const article = { title: s.headline, excerpt: s.text, source: s.source, language: item.language };
    const known = possibleMatches(article, log);
    const r = known.length ? await judgeArticle(client, db, null, article, known).catch(() => null) : null;
    if (r?.story) {
      const route = routeFor(r.judgment);
      await db.from("story_items").upsert(
        { story_id: r.story.id, item_id: item.id, digest_date: date, role: route === "repeat" || route === "new" ? "developing" : route, piece_type: r.judgment.pieceType, depth: r.judgment.depth, p_match: r.judgment.pMatch, p_new_fact: r.judgment.pNewFact, p_decision: r.judgment.pDecision, outlet: s.source, used: true, headline: s.headline, line: s.text },
        { onConflict: "item_id", ignoreDuplicates: true },
      );
      r.story.summary = appendRead(r.story.summary, date, s.text);
      await db.from("stories").update({ summary: r.story.summary, last_seen: date }).eq("id", r.story.id);
      extended++;
      console.log(`[seed] ${date} extends  ${r.story.title.slice(0, 50)}  <-  ${s.headline.slice(0, 60)} (${s.source}, match ${r.judgment.pMatch})`);
      continue;
    }
    const { data: story } = await db
      .from("stories")
      .insert({ title: s.headline, summary: `${date}: ${s.text}`, keys: entityKeys(s.text), section: s.section, first_seen: date, last_seen: date })
      .select("id")
      .single();
    if (!story) continue;
    await db.from("story_items").upsert({ story_id: story.id, item_id: item.id, digest_date: date, role: "new", outlet: s.source, used: true, headline: s.headline, line: s.text }, { onConflict: "item_id", ignoreDuplicates: true });
    opened++;
  }
  console.log(`[seed] ${date}: ${opened} stories opened, ${extended} extended`);
}
process.exit(0);
