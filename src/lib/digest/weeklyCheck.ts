import { dashViolations } from "../companies/describe.ts";
import { boldIssues, looksSpanish, sentenceCount, untaggedBolds, words } from "./check.ts";
import type { Candidate, DigestContent, Episode, ListSection, WriterOutput } from "./types.ts";
import { LIST_SECTIONS, SECTION_TITLES } from "./types.ts";
import { WEEKEND_MAX, WEEKLY_STORIES, type WeeklyOutput, type WeeklyInputs } from "./weekly.ts";

// Stage 5 Check for the weekly (code). Problems go back to the writer once.

export const WEEKLY_MAX_WORDS = 5000;
export const INTRO_WORDS = { min: 380, max: 760 } as const;

export const introParagraphs = (t: string) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

export function checkWeekly(out: WeeklyOutput, inp: WeeklyInputs, allowedNames: string[]): string[] {
  const problems: string[] = [];
  const dashes = (where: string, text: string) => {
    const d = dashViolations(text, allowedNames);
    if (d.length) problems.push(`${where}: remove hyphens or dashes in ${d.slice(0, 3).join(", ")}.`);
  };
  const storyByN = new Map(inp.stories.map((s) => [s.story, s]));

  // Intro: the longest part, in paragraphs, every development bolded and tagged with its section.
  const iw = words(out.intro);
  if (iw < INTRO_WORDS.min || iw > INTRO_WORDS.max) problems.push(`intro has ${iw} words; write 4 to 6 paragraphs, about 450 to 650 words.`);
  const paras = introParagraphs(out.intro);
  if (paras.length < 3) problems.push(`intro has ${paras.length} paragraph(s); write 4 to 6, separated by a blank line.`);
  // Judged over the whole intro: a one sentence "what to watch" close needs no bold.
  problems.push(...boldIssues("intro", out.intro, 0.5));
  const untagged = untaggedBolds(out.intro);
  if (untagged.length) problems.push(`intro: start every bold with its section key in braces, like **{energy}COP31 talks collapsed**; fix ${untagged.slice(0, 2).join(", ")}.`);
  dashes("intro", out.intro);
  const texts = [out.intro, ...LIST_SECTIONS.map((s) => out.sections[s].paragraph)];
  if (texts.some((t) => /\b(this|the) reader\b/i.test(t))) problems.push(`never write "the reader" or "this reader"; write about the news.`);
  if (texts.some((t) => /\b(wildcard|spain_europe|deals_people)\b/i.test(t.replace(/\{\w+\}/g, "")))) problems.push(`never write section keys such as "wildcard" in the text; say "the rest of the world" or name the news.`);

  const used = new Set<number>();
  for (const s of LIST_SECTIONS) {
    const sec = out.sections[s];
    const name = SECTION_TITLES[s];
    const pool = inp.stories.filter((x) => x.section === s).length;
    const spanish = s === "mexico";
    if (pool) {
      const pw = words(sec.paragraph);
      if (pw < 90 || pw > 260) problems.push(`${name}: the paragraph has ${pw} words; write about 120 to 200.`);
      if (/\*\*\{/.test(sec.paragraph)) problems.push(`${name}: section paragraphs never use {section} braces in bold.`);
      problems.push(...boldIssues(`${name} paragraph`, sec.paragraph));
      if (spanish && !looksSpanish(sec.paragraph)) problems.push(`${name}: the paragraph must be in Spanish.`);
    } else if (sec.paragraph.trim() || sec.stories.length) problems.push(`${name}: its pool is empty, so leave the paragraph and stories empty.`);
    dashes(`${name} paragraph`, sec.paragraph);

    const need = Math.min(WEEKLY_STORIES.min, pool);
    if (sec.stories.length < need || sec.stories.length > WEEKLY_STORIES.max) problems.push(`${name}: ${sec.stories.length} stories; write ${need === pool ? need : `${need} to ${WEEKLY_STORIES.max}`} from its pool.`);
    for (const st of sec.stories) {
      const input = storyByN.get(st.story);
      if (!input || input.section !== s) {
        problems.push(`${name}: story ${st.story} is not in this section's pool.`);
        continue;
      }
      if (used.has(st.story)) problems.push(`story ${st.story} is used twice.`);
      used.add(st.story);
      if (words(st.title) > 14) problems.push(`story ${st.story}: the title has ${words(st.title)} words; at most 12.`);
      if (words(st.what_happened) > 65 || sentenceCount(st.what_happened) > 2) problems.push(`story ${st.story}: what_happened is one or two sentences, at most 55 words.`);
      if (st.best_read === null || !input.pieces.some((p) => p.read === st.best_read)) problems.push(`story ${st.story}: best_read must be one of its pieces (${input.pieces.map((p) => p.read).join(", ")}).`);
      if (!st.why?.trim()) problems.push(`story ${st.story}: write why its best read is the best.`);
      else if (words(st.why) > 38) problems.push(`story ${st.story}: why has ${words(st.why)} words; one sentence, at most 30.`);
      if (spanish && !looksSpanish(st.what_happened)) problems.push(`story ${st.story} must be written in Spanish.`);
      if ([st.title, st.what_happened, st.why ?? ""].some((t) => t.includes("*"))) problems.push(`story ${st.story}: no bold or asterisks in stories.`);
      for (const t of [st.title, st.what_happened, st.why ?? ""]) dashes(`story ${st.story}`, t);
    }
  }

  const weekendByN = new Map(inp.weekend.map((c) => [c.n, c]));
  const seen = new Set<number>();
  if (out.weekend.length > WEEKEND_MAX) problems.push(`weekend has ${out.weekend.length} items; at most ${WEEKEND_MAX}.`);
  for (const w of out.weekend) {
    if (!weekendByN.has(w.item)) problems.push(`weekend: item ${w.item} is not in the weekend list.`);
    if (seen.has(w.item)) problems.push(`weekend: item ${w.item} is used twice.`);
    seen.add(w.item);
    if (words(w.line) > 22) problems.push(`weekend: item ${w.item} line has ${words(w.line)} words; at most 18.`);
    if (w.line.includes("*")) problems.push(`weekend: item ${w.item}: no bold or asterisks in lines.`);
    if (w.section === "mexico" && !looksSpanish(w.line)) problems.push(`weekend: item ${w.item} is in México, so write it in Spanish.`);
    dashes(`weekend item ${w.item}`, w.line);
  }

  if (out.listen.length > 4) problems.push(`listen has ${out.listen.length} episodes; at most 4.`);
  for (const l of out.listen) if (!inp.episodes.some((e) => e.n === l.episode)) problems.push(`listen: episode ${l.episode} is not in the list.`);

  const total =
    iw +
    LIST_SECTIONS.reduce((n, s) => n + words(out.sections[s].paragraph) + out.sections[s].stories.reduce((m, st) => m + words(st.title) + words(st.what_happened) + words(st.why ?? ""), 0), 0) +
    out.weekend.reduce((n, w) => n + words(w.line), 0);
  if (total > WEEKLY_MAX_WORDS) problems.push(`the roundup has ${total} words; at most ${WEEKLY_MAX_WORDS}. Tighten the section paragraphs.`);
  return problems;
}

/** The stored weekly. Every URL comes from the story pools, weekend list or episodes by number. */
export function assembleWeekly(out: WeeklyOutput, inp: WeeklyInputs, warning: string | null): DigestContent {
  const storyByN = new Map(inp.stories.map((s) => [s.story, s]));
  const done = new Set<number>();
  const sections = LIST_SECTIONS.map((key) => {
    const sec = out.sections[key];
    const items = sec.stories.flatMap((st) => {
      const input = storyByN.get(st.story);
      if (!input || input.section !== key || done.has(st.story)) return [];
      done.add(st.story);
      // A missing or invalid pick falls back to the pool's first piece (the strongest by depth).
      const piece = input.pieces.find((p) => p.read === st.best_read) ?? input.pieces[0];
      if (!piece) return [];
      const headline = piece.title.replace(/^(transcript|opinion|analysis|podcast|newsletter|explainer)\s*:\s*/i, "").trim();
      return [{ headline: st.title.trim(), summary: st.what_happened.trim(), source: piece.outlet, url: piece.url, context: null, read: { headline, source: piece.outlet, url: piece.url, line: (st.why ?? "").trim() } }];
    });
    return { key, title: SECTION_TITLES[key], synthesis: sec.paragraph.trim() || null, items };
  });

  const weekendByN = new Map(inp.weekend.map((c) => [c.n, c]));
  const shown = new Set<number>();
  const weekend = out.weekend.flatMap((w) => {
    const c = weekendByN.get(w.item);
    if (!c || shown.has(w.item)) return [];
    shown.add(w.item);
    return [{ line: w.line.trim(), source: c.source, url: c.url, section: w.section, ...(w.deal ? { deal: true } : {}) }];
  });

  const episodes = new Map(inp.episodes.map((e: Episode) => [e.n, e]));
  const listen = out.listen.flatMap((l) => {
    const e = episodes.get(l.episode);
    return e ? [{ show: e.show, title: e.title, url: e.url, line: l.line.trim() }] : [];
  });

  return {
    date: inp.weekOf,
    kind: "weekly",
    format: "stories",
    today: introParagraphs(out.intro).join("\n\n"),
    sections,
    ...(weekend.length ? { weekend } : {}),
    learn: [],
    listen,
    warning,
  };
}

/**
 * The weekend picks in the daily writer's shape, so the story log records them as read:
 * Monday's brief then skips them and treats later news on them as follow ups.
 */
export function weekendAsDaily(out: WeeklyOutput, weekend: Candidate[]): WriterOutput {
  const empty = () => ({ paragraph: "", items: [] as WriterOutput["sections"]["energy"]["items"], context: null, context_company: null });
  const sections = Object.fromEntries(LIST_SECTIONS.map((s) => [s, empty()])) as WriterOutput["sections"];
  const still: WriterOutput["still_developing"] = [];
  const byN = new Map(weekend.map((c) => [c.n, c]));
  for (const w of out.weekend) {
    const c = byN.get(w.item);
    if (!c) continue;
    if (c.route === "developing") still.push({ item: w.item, section: w.section as ListSection, line: w.line });
    else sections[w.section].items.push({ item: w.item, also: [], line: w.line, sub: null, deal: w.deal });
  }
  return { today: "", sections, listen: [], still_developing: still, worth_reading: [], dropped: [] };
}
