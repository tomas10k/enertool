import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListSection } from "../../src/lib/digest/types.ts";
import { LIST_SECTIONS } from "../../src/lib/digest/types.ts";
import type { WeekStory } from "../../src/lib/digest/weekly.ts";
import { storyCoverage } from "../../src/lib/stories/route.ts";

// Sunday: each section's pool of the week's stories from the story log, ranked by
// coverage (outlets times days) then relevance, each with its pieces: every outlet's
// article on it, analysis and opinion first, so there is always a best read to pick.

const PREFERRED = /financial times|wall street journal|new york times|wired|bloomberg|economist|heatmap|latitude/i;
export const POOL_PER_SECTION = 10;
const MAX_PIECES = 5;

type Row = {
  story_id: string;
  digest_date: string;
  piece_type: string | null;
  depth: number | null;
  outlet: string | null;
  used: boolean;
  line: string | null;
  stories: { title: string; section: string | null };
  items: { title: string; excerpt: string | null; canonical_url: string | null; item_labels: { relevance: number } | null };
};

/** Rank pieces: analysis with depth first, then depth, then strong outlets. */
export function rankPieces<T extends { piece_type: string | null; depth: number | null; outlet: string | null }>(rows: T[]): T[] {
  const a = (r: T) => Number(r.piece_type === "analysis" || r.piece_type === "opinion" || r.piece_type === "explainer");
  return [...rows].sort((x, y) => a(y) - a(x) || Number(y.depth ?? 0) - Number(x.depth ?? 0) || Number(PREFERRED.test(y.outlet ?? "")) - Number(PREFERRED.test(x.outlet ?? "")));
}

/** Stories logged in [from, until): `until` is the Sunday, so this Sunday's weekend picks start next week. */
export async function loadWeekStories(db: SupabaseClient, from: string, until: string): Promise<WeekStory[]> {
  const { data, error } = await db
    .from("story_items")
    .select("story_id, digest_date, piece_type, depth, outlet, used, line, stories!inner(title, section), items!inner(title, excerpt, canonical_url, item_labels(relevance))")
    .gte("digest_date", from)
    .lt("digest_date", until)
    .limit(5000);
  if (error) throw new Error(`story items: ${error.message}`);
  const byStory = new Map<string, Row[]>();
  for (const r of (data ?? []) as unknown as Row[]) byStory.set(r.story_id, [...(byStory.get(r.story_id) ?? []), r]);

  const ranked = [...byStory.values()].map((rows) => {
    const s = rows[0]!.stories;
    const section = (LIST_SECTIONS as readonly string[]).includes(s.section ?? "") ? (s.section as ListSection) : "wildcard";
    const coverage = storyCoverage(rows);
    const relevance = Math.max(0, ...rows.map((r) => Number(r.items.item_labels?.relevance ?? 0)));
    return { rows, title: s.title, section, coverage, relevance };
  });

  let story = 1;
  let read = 1;
  const out: WeekStory[] = [];
  for (const section of LIST_SECTIONS) {
    const pool = ranked
      .filter((s) => s.section === section && s.rows.some((r) => r.items.canonical_url))
      .sort((a, b) => b.coverage - a.coverage || b.relevance - a.relevance || b.rows.length - a.rows.length)
      .slice(0, POOL_PER_SECTION);
    for (const s of pool) {
      const urls = new Set<string>();
      const pieces = rankPieces(s.rows.filter((r) => r.items.canonical_url && !urls.has(r.items.canonical_url) && urls.add(r.items.canonical_url)))
        .slice(0, MAX_PIECES)
        .map((r) => ({
          read: read++,
          outlet: r.outlet ?? "Source",
          piece_type: r.piece_type,
          depth: r.depth === null ? null : Number(r.depth),
          title: r.items.title,
          excerpt: (r.items.excerpt ?? "").slice(0, 400),
          url: r.items.canonical_url!,
        }));
      const timeline = s.rows
        .filter((r) => r.used && r.line)
        .sort((a, b) => a.digest_date.localeCompare(b.digest_date))
        .map((r) => ({ date: r.digest_date, text: r.line! }));
      out.push({ story: story++, section, title: s.title, coverage: s.coverage, relevance: s.relevance, timeline, pieces });
    }
  }
  return out;
}
