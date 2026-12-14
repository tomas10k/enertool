import { similarTitles } from "../digest/select.ts";

// Matching prefilter (code): which logged stories an article might be about.
// Cheap and loose on purpose; Jev makes the actual call (scripts/pipeline/stories.ts).

/** Capitalized words that say nothing about which story it is. */
const STOP = new Set(
  (
    "the a an and or but for with from into after before over under about as at by in on of to its his her their this that these those new how why what who when where " +
    "says said will would could may might more most first last year years week today yesterday monday tuesday wednesday thursday friday saturday sunday " +
    "january february march april may june july august september october november december " +
    "el la los las lo de del en un una unos unas por para con sin sobre tras ante y o que se su sus al es son más hoy ayer este esta estos estas"
  ).split(/\s+/),
);

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Money like "$44bn", "44 billion", "1.5 mil millones" becomes "44b" / "1.5b"; millions become "m". */
function amounts(text: string): string[] {
  const out: string[] = [];
  const re = /\$?\s?(\d+(?:[.,]\d+)?)\s?(bn|billion|b\b|mil millones|millardos|m\b|mn|million|millones)/gi;
  for (const m of text.matchAll(re)) {
    const num = m[1]!.replace(",", ".");
    const unit = /^(bn|billion|b|mil millones|millardos)$/i.test(m[2]!) ? "b" : "m";
    out.push(`${Number(num)}${unit}`);
  }
  return out;
}

/** Entity tokens: names, acronyms (COP31, FERC), and amounts. */
export function entityKeys(text: string): string[] {
  const keys = new Set<string>();
  for (const m of text.matchAll(/[\p{Lu}][\p{L}\p{N}&'’.]*[\p{L}\p{N}]|[\p{N}]*[\p{Lu}]{2,}[\p{N}]*/gu)) {
    const k = fold(m[0]).replace(/['’]s$/, "").replace(/\./g, "");
    if (k.length < 3 || STOP.has(k)) continue;
    keys.add(k);
  }
  for (const a of amounts(text)) keys.add(a);
  return [...keys];
}

export interface LoggedStory {
  id: string;
  title: string;
  summary: string;
  keys: string[];
}

export const MAX_KNOWN = 4;
const MIN_SHARED = 2;
/** A coded name (COP31, G20, A320) in at most this many logged stories pairs on its own. */
const RARE_IN_LOG = 2;

/**
 * Up to 4 logged stories worth asking Jev about, best first: they share 2 entity tokens
 * with the article, or one coded name that names the logged story (letters and
 * digits like COP31, in its title, rare in the log; plain words like Mexico are too common), or a similar title.
 */
export function possibleMatches(article: { title: string; excerpt: string }, stories: LoggedStory[]): LoggedStory[] {
  const mine = new Set(entityKeys(`${article.title} ${article.excerpt}`));
  const inStories = new Map<string, number>();
  for (const s of stories) for (const k of new Set(s.keys)) inStories.set(k, (inStories.get(k) ?? 0) + 1);
  const distinctive = (k: string) => (inStories.get(k) ?? 0) <= RARE_IN_LOG && /[a-z]/.test(k) && /\d/.test(k);
  return stories
    .map((s) => {
      const shared = s.keys.filter((k) => mine.has(k));
      const inTitle = new Set(entityKeys(s.title));
      return { s, shared: shared.length, rare: shared.some((k) => distinctive(k) && inTitle.has(k)), similar: similarTitles(article.title, s.title) };
    })
    .filter((x) => x.shared >= MIN_SHARED || x.rare || x.similar)
    .sort((a, b) => Number(b.similar) - Number(a.similar) || b.shared - a.shared || Number(b.rare) - Number(a.rare))
    .slice(0, MAX_KNOWN)
    .map((x) => x.s);
}
