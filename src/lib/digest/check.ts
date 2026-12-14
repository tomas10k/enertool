import { dashViolations } from "../companies/describe.ts";
import { similarTitles } from "./select.ts";
import type { Candidate, ListSection, WriterOutput } from "./types.ts";
import { LIST_SECTIONS, SECTION_TITLES, SUBSECTIONS } from "./types.ts";

// Stage 5 Check (code). Problems go back to the writer once; if they remain,
// the digest is still sent, with a warning footer.

/** The whole daily (today, paragraphs, lines, notes, updates, reads) stays under this many words. */
export const MAX_DIGEST_WORDS = 3000;

export function words(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/** Sentences, ignoring dots inside numbers and common abbreviations. */
export function sentenceCount(text: string): number {
  const cleaned = text.replace(/\b(U\.S|U\.K|e\.g|i\.e|Inc|Corp|Co|Mr|Ms|Dr|St|vs|No)\./g, "$1").replace(/(\d)\.(\d)/g, "$1$2");
  return cleaned.split(/[.!?](?:\s|$)/).map((x) => x.trim()).filter(Boolean).length;
}

const ES = /\b(el|la|los|las|de|del|que|en|por|para|con|una|un|se|su|sus|es|más|según|años)\b/gi;
const EN = /\b(the|of|and|to|in|for|with|that|is|on|by|from|its|at|as|this|will)\b/gi;

/** Rough language guess from stopwords: good enough to catch an untranslated item. */
export function looksSpanish(text: string): boolean {
  const es = (text.match(ES) ?? []).length;
  const en = (text.match(EN) ?? []).length;
  return es > en;
}

/** Bolds in a Today or intro paragraph that lack their {section} color tag. */
export function untaggedBolds(text: string): string[] {
  return (text.match(/\*\*([^*]+)\*\*/g) ?? []).filter((b) => !/^\*\*\{(energy|macro|tech|mexico|spain_europe|wildcard)\}/.test(b));
}

/** Smart bolding: every development carries a short bold, so most sentences have one. */
export function boldIssues(where: string, text: string, ratio = 0.6): string[] {
  if (!text.trim()) return [];
  const out: string[] = [];
  const bolds = text.match(/\*\*([^*]+)\*\*/g) ?? [];
  const sentences = sentenceCount(text.replace(/\*\*/g, ""));
  if (bolds.length < Math.ceil(sentences * ratio)) out.push(`${where}: ${bolds.length} bold phrases in ${sentences} sentences; bold the development in every sentence that reports one.`);
  if (bolds.some((b) => words(b) > 22)) out.push(`${where}: a bold phrase runs past 18 words; bold the core claim only.`);
  if ((text.match(/\*\*/g) ?? []).length % 2) out.push(`${where}: unbalanced ** bold markers.`);
  return out;
}

export function checkDigest(out: WriterOutput, candidates: Candidate[], allowedNames: string[], companySlugs: Set<string>, episodeCount: number): string[] {
  const problems: string[] = [];
  const byN = new Map(candidates.map((c) => [c.n, c]));
  const accounted = new Map<number, number>(); // item -> times written, collapsed, developing or dropped
  const account = (n: number) => accounted.set(n, (accounted.get(n) ?? 0) + 1);
  const dashes = (where: string, text: string) => {
    const d = dashViolations(text, allowedNames);
    if (d.length) problems.push(`${where}: remove hyphens or dashes in ${d.slice(0, 3).join(", ")}.`);
  };

  if (words(out.today) < 110 || words(out.today) > 240) problems.push(`today has ${words(out.today)} words; write 6 to 8 sentences, about 150 to 200 words.`);
  const untagged = untaggedBolds(out.today);
  if (untagged.length) problems.push(`today: start every bold with its section key in braces, like **{energy}COP31 talks collapsed**; fix ${untagged.slice(0, 2).join(", ")}.`);
  const tagged = LIST_SECTIONS.map((s) => out.sections[s].paragraph).find((t) => /\*\*\{/.test(t));
  if (tagged) problems.push(`section paragraphs never use {section} braces in bold.`);
  for (const [where, t] of [["today", out.today], ...LIST_SECTIONS.map((s) => [`${SECTION_TITLES[s]} paragraph`, out.sections[s].paragraph] as const)] as const) {
    problems.push(...boldIssues(where, t));
  }
  const meta = [out.today, ...LIST_SECTIONS.map((s) => out.sections[s].paragraph)].find((t) => /\b(this|the) reader\b/i.test(t));
  if (meta) problems.push(`never write "the reader" or "this reader"; write about the news.`);
  dashes("today", out.today);
  const updatesIn = (s: ListSection) => out.still_developing.filter((r) => r.section === s).length;

  for (const s of LIST_SECTIONS) {
    const sec = out.sections[s];
    const name = SECTION_TITLES[s];
    const spanish = s === "mexico";
    const lines = sec.items.length;

    if (lines || updatesIn(s)) {
      if (!sec.paragraph.trim()) problems.push(`${name}: write the trend paragraph.`);
      const pw = words(sec.paragraph);
      const floor = lines > 8 ? 150 : lines >= 4 ? 100 : 0;
      if (pw > 320) problems.push(`${name}: the paragraph has ${pw} words; keep it under about 250.`);
      if (pw < floor) problems.push(`${name}: the paragraph has ${pw} words for ${lines} stories; write at least ${floor}, covering the 4 to 6 most important stories with context.`);
      if (spanish && sec.paragraph && !looksSpanish(sec.paragraph)) problems.push(`${name}: the paragraph must be in Spanish.`);
    } else if (sec.paragraph.trim()) problems.push(`${name}: no stories, so leave the paragraph empty.`);
    dashes(`${name} paragraph`, sec.paragraph);

    if (sec.context) {
      if (sentenceCount(sec.context) > 2) problems.push(`${name}: the context note is one or two sentences.`);
      dashes(`${name} context`, sec.context);
    }
    if (sec.context_company && !companySlugs.has(sec.context_company)) problems.push(`${name}: context_company "${sec.context_company}" is not a listed tracked company; use null.`);

    const subs = s === "energy" || s === "tech" ? (Object.keys(SUBSECTIONS[s]) as string[]) : null;
    for (const it of sec.items) {
      const c = byN.get(it.item);
      if (!c) {
        problems.push(`${name}: item ${it.item} is not a candidate.`);
        continue;
      }
      account(it.item);
      for (const a of it.also) {
        if (!byN.has(a) || a === it.item) problems.push(`item ${it.item}: also lists ${a}, which is not another candidate.`);
        else account(a);
      }
      if (c.route === "developing" || c.route === "read") problems.push(`item ${it.item} is from the ${c.route === "read" ? "reads" : "developing"} list; use it only there.`);
      if (subs && (!it.sub || !subs.includes(it.sub))) problems.push(`item ${it.item}: sub must be one of ${subs.join(", ")} in ${name}.`);
      if (!subs && it.sub) problems.push(`item ${it.item}: sub is only for Energy and Tech; use null in ${name}.`);
      if (it.line.includes("*")) problems.push(`item ${it.item}: no bold or asterisks in lines.`);
      if (words(it.line) > 22) problems.push(`item ${it.item}: the line has ${words(it.line)} words; keep the title, at most 18 words.`);
      if (spanish && !looksSpanish(it.line)) problems.push(`item ${it.item} must be written in Spanish.`);
      if (!spanish && s !== "spain_europe" && looksSpanish(it.line)) problems.push(`item ${it.item} must be written in English.`);
      dashes(`item ${it.item}`, it.line);
    }
  }

  // The same event from two outlets must not appear twice (spec: never repeat a story).
  const written = LIST_SECTIONS.flatMap((s) => out.sections[s].items.map((it) => ({ s, it })));
  for (let i = 0; i < written.length; i++) {
    for (let j = i + 1; j < written.length; j++) {
      const a = written[i]!;
      const b = written[j]!;
      if (similarTitles(a.it.line, b.it.line)) problems.push(`items ${a.it.item} (${SECTION_TITLES[a.s]}) and ${b.it.item} (${SECTION_TITLES[b.s]}) cover the same story; keep one and put the other in its also.`);
    }
  }

  // Known stories: one line each, only from their own list.
  // Updates come only from the developing list; Worth the read may pick any candidate but a developing one.
  const lists = [
    { name: "still_developing", rows: out.still_developing, route: "developing", max: 12, maxWords: 38 },
    { name: "worth_reading", rows: out.worth_reading, route: "any", max: 2, maxWords: 45 },
  ] as const;
  for (const l of lists) {
    if (l.rows.length > l.max) problems.push(`${l.name} has ${l.rows.length} items; at most ${l.max}.`);
    for (const r of l.rows) {
      const c = byN.get(r.item);
      if (!c || (l.route === "developing" ? c.route !== "developing" : c.route === "developing")) {
        problems.push(l.route === "developing" ? `${l.name}: item ${r.item} is not in the developing list.` : `${l.name}: item ${r.item} is a developing update; use it in still_developing.`);
        continue;
      }
      account(r.item);
      if (words(r.line) > l.maxWords) problems.push(`${l.name}: item ${r.item} line has ${words(r.line)} words; one sentence.`);
      dashes(`${l.name} item ${r.item}`, r.line);
    }
  }

  // Collectively exhaustive: every must cover candidate accounted for exactly once.
  for (const d of out.dropped) {
    if (!byN.has(d.item)) problems.push(`dropped: item ${d.item} is not a candidate.`);
    else account(d.item);
  }
  const missing = candidates.filter((c) => c.mustCover && c.route !== "read" && !accounted.has(c.n)).map((c) => c.n);
  if (missing.length) problems.push(`must_cover items ${missing.join(", ")} are missing: write each one, add it to the also of an item on the same event, or list it in dropped with a reason.`);
  const twice = [...accounted].filter(([, k]) => k > 1).map(([n]) => n);
  if (twice.length) problems.push(`items ${twice.join(", ")} are accounted for more than once (written, also, still_developing or dropped); use each once.`);

  const total =
    words(out.today) +
    LIST_SECTIONS.reduce((n, s) => n + words(out.sections[s].paragraph) + words(out.sections[s].context ?? "") + out.sections[s].items.reduce((m, it) => m + words(it.line), 0), 0) +
    [...out.still_developing, ...out.worth_reading].reduce((n, r) => n + words(r.line), 0);
  if (total > MAX_DIGEST_WORDS) problems.push(`the brief has ${total} words; at most ${MAX_DIGEST_WORDS}. Tighten paragraphs and drop optional items.`);

  if (out.listen.length > 4) problems.push(`listen has ${out.listen.length} episodes; at most 4.`);
  for (const l of out.listen) if (l.episode < 1 || l.episode > episodeCount) problems.push(`listen: episode ${l.episode} is not in the list.`);
  return problems;
}
