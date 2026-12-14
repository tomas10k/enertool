import { parse, type HTMLElement } from "node-html-parser";
import { cleanText, truncate } from "./text.ts";

// Splits one newsletter email into individual stories. Heuristic: each editorial
// link anchors a story; its surrounding content block gives the headline and
// excerpt. Junk (footer, unsubscribe, social, sponsor) is dropped by pattern.
// Newsletter text is untrusted data: it is only ever extracted, never obeyed.

export interface SplitStory {
  title: string;
  url: string;
  excerpt: string;
}

export interface SplitOptions {
  /** Extra junk patterns for a specific source (per source overrides). */
  skipText?: RegExp[];
  maxStories?: number;
}

const JUNK_TEXT =
  /unsubscribe|manage (your )?(preferences|subscriptions?|email)|view (it )?(in|on) (your )?browser|view online|read online|privacy|terms of (use|service)|update your (email|profile)|forward(ed)? (this|to a friend)|share this|sign up|subscribe( now)?$|download (the|our) app|advertis(e|ing) with|contact us|email preferences|was this (email )?forwarded|follow us|you('| a)re receiving this|update (your )?preferences|spread the word|refer (a|your) friends?|reaches your inbox|whitelist|safe senders?|address book|log ?in|sign ?in|create (an|your) account|darte de baja|darse de baja|cancelar (la )?suscripci|ver en (el )?navegador/i;
const JUNK_HREF =
  /unsubscribe|optout|opt-out|preferences|manage|privacy|terms|mailto:|facebook\.com|twitter\.com|x\.com\/|linkedin\.com\/(company|in|share)|instagram\.com|youtube\.com|tiktok\.com|threads\.net|apps\.apple\.com|play\.google\.com|\/subscribe|\/signup|\/advertise|\/account|view-?in-?browser|webversion|list-manage\.com\/(profile|unsubscribe)|\/signup|\/login|\/newsletters?\/?($|\?|[a-z-]+-login)|docs\.aweber\.com|\/help\/|support\.|\/feedback/i;
const SPONSOR = /\b(sponsored|presented by|advertisement|paid (post|partnership)|partner content|brought to you by|together with)\b/i;
const BLOCK_TAGS = new Set(["P", "LI", "TD", "DIV", "TR", "SECTION", "ARTICLE", "H1", "H2", "H3", "H4", "TABLE"]);
const HEADLINE_TAGS = "h1, h2, h3, h4, strong, b";
// A bold publication name is a citation ("*The Wall Street Journal"), not a headline.
const PUBLICATION = /^(the )?(wall street journal|new york times|financial times|washington post|bloomberg( news)?|reuters|associated press|axios|politico|the economist|the information|heatmap|canary media|utility dive|latitude media|e&e news|el pa[ií]s|expansi[oó]n|cinco d[ií]as)[.:]?$/i;

/**
 * A title that names no event: an outlet citation ("The Wall Street Journal"), a
 * newsletter label ("Why it matters:"), or a short fragment ("Nvidia announced Monday").
 */
export function isWeakTitle(title: string): boolean {
  const t = title.replace(/^[^\p{L}\p{N}"“‘¿¡]+/u, "").trim();
  return PUBLICATION.test(t) || /:\s*$/.test(t) || t.split(/\s+/).length <= 4;
}

/** Keeps a real headline; otherwise uses the story's first sentence (quotes and bullets stripped). */
export function betterTitle(title: string, excerpt: string): string {
  if (!isWeakTitle(title)) return title;
  const text = excerpt.replace(/^[^\p{L}\p{N}]+/u, "").replace(/["”’]+\s*$/, "").trim();
  const first = text.match(/^.{10,240}?[.!?](?=\s|$)/u)?.[0] ?? text.slice(0, 160);
  const clean = (t: string) => t.replace(/^[^\p{L}\p{N}"“‘¿¡]+/u, "").trim();
  // A fragment ("Nvidia announced Monday morning") continues in the excerpt; a citation or label is dropped.
  const fragment = !PUBLICATION.test(clean(title)) && !/:\s*$/.test(title);
  const out = fragment ? `${clean(title)} ${first}` : first;
  return out.length >= 20 ? out.replace(/["”]+$/, "").trim() : title;
}

function textOf(el: HTMLElement): string {
  return cleanText(el.textContent ?? "");
}

function isEditorialLink(a: HTMLElement, skip: RegExp[]): boolean {
  const href = (a.getAttribute("href") ?? "").trim();
  const text = textOf(a);
  return /^https?:\/\//i.test(href) && !JUNK_HREF.test(href) && !!text && !skip.some((re) => re.test(text));
}

/**
 * The story's content block: the largest ancestor (up to 1500 characters) that
 * contains only this one editorial link, so neighbouring stories never merge.
 */
function storyBlock(anchor: HTMLElement, skip: RegExp[]): HTMLElement {
  let best: HTMLElement = anchor;
  for (let el = anchor.parentNode as HTMLElement | null; el && el.tagName; el = el.parentNode as HTMLElement | null) {
    if (textOf(el).length > 1500) break;
    const editorial = new Set(el.querySelectorAll("a[href]").filter((a) => isEditorialLink(a, skip)).map((a) => a.getAttribute("href")));
    if (editorial.size > 1) break;
    if (BLOCK_TAGS.has(el.tagName)) best = el;
  }
  return best;
}

/** The closest paragraph-like element around the link (the link itself if none). */
function enclosingBlock(anchor: HTMLElement): HTMLElement {
  for (let el = anchor.parentNode as HTMLElement | null; el && el.tagName; el = el.parentNode as HTMLElement | null) {
    if (BLOCK_TAGS.has(el.tagName)) return el;
  }
  return anchor;
}

/**
 * The story headline: a heading or bold lead in the block, or the link text itself
 * when the link opens the block and reads like a headline. Links in the middle of
 * a sentence ("voters demanding that politicians") are citations, not stories: null.
 */
function headlineFor(anchorText: string, block: HTMLElement, context: HTMLElement): string | null {
  const lead = block
    .querySelectorAll(HEADLINE_TAGS)
    .map((el) => textOf(el).replace(/^[*•\s]+/, ""))
    .find((t) => t.length >= 15 && t.length <= 200 && !PUBLICATION.test(t));
  if (lead) return lead.replace(/^[*•\s]+/, "");
  const opensBlock = textOf(context).startsWith(anchorText);
  const looksLikeHeadline = /^[\p{Lu}\p{N}"'“‘¿¡]/u.test(anchorText) && anchorText.split(/\s+/).length >= 4;
  return opensBlock && looksLikeHeadline ? anchorText : null;
}

export function splitNewsletter(html: string, opts: SplitOptions = {}): SplitStory[] {
  const root = parse(html, { blockTextElements: { script: false, style: false, noscript: false } });
  root.querySelectorAll("head, script, style, noscript, [style*='display:none'], [style*='display: none']").forEach((n) => n.remove());
  const skip = [JUNK_TEXT, ...(opts.skipText ?? [])];

  const stories: SplitStory[] = [];
  const seenUrls = new Set<string>();
  const usedBlocks = new Set<HTMLElement>();

  for (const a of root.querySelectorAll("a[href]")) {
    if (!isEditorialLink(a, skip)) continue;
    const href = (a.getAttribute("href") ?? "").trim();
    const anchorText = textOf(a);
    if (seenUrls.has(href)) continue;

    const block = storyBlock(a, skip);
    if (usedBlocks.has(block)) continue;
    const blockText = textOf(block);
    if (blockText.length < 40 || SPONSOR.test(blockText) || skip.some((re) => re !== JUNK_TEXT && re.test(blockText))) continue;

    // A link alone (its paragraph holds other links too) is judged by that paragraph:
    // in the middle of a sentence it is a citation, e.g. "on the heels of Fervo's IPO".
    const title = headlineFor(anchorText, block, block === a ? enclosingBlock(a) : block);
    if (!title || title.length < 15) continue;
    const excerpt = truncate(blockText.replace(title, "").trim() || blockText, 600);

    seenUrls.add(href);
    usedBlocks.add(block);
    stories.push({ title: truncate(betterTitle(title, excerpt), 220), url: href, excerpt });
    if (stories.length >= (opts.maxStories ?? 40)) break;
  }
  return stories;
}

/** Plain text fallback: a URL line becomes a story titled by the nearest text line above it. */
export function splitPlainText(text: string, opts: SplitOptions = {}): SplitStory[] {
  const lines = text.split(/\r?\n/).map((l) => cleanText(l)).filter(Boolean);
  const stories: SplitStory[] = [];
  lines.forEach((line, i) => {
    const m = line.match(/https?:\/\/\S+/);
    if (!m || JUNK_HREF.test(m[0])) return;
    const title = (line.replace(m[0], "").trim() || lines[i - 1] || "").replace(/[\s:([<-]+$/, "");
    if (title.length < 15 || JUNK_TEXT.test(title) || (opts.skipText ?? []).some((re) => re.test(title))) return;
    stories.push({ title: truncate(title, 220), url: m[0].replace(/[>)\].,]+$/, ""), excerpt: truncate(lines.slice(i + 1, i + 3).join(" "), 600) });
  });
  return stories.slice(0, opts.maxStories ?? 40);
}
