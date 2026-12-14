import { findCompanies } from "./select.ts";
import type { Candidate, DigestContent, Episode, WriterOutput } from "./types.ts";
import { LIST_SECTIONS, SECTION_TITLES, SUBSECTIONS } from "./types.ts";

// Builds the stored digest from the writer's output. Every URL comes from the
// candidate list by item number, never from model text.

export function assembleDigest(opts: {
  date: string;
  out: WriterOutput;
  candidates: Candidate[];
  episodes: Episode[];
  companies: Map<string, string>; // slug -> name
  warning: string | null;
}): DigestContent {
  const byN = new Map(opts.candidates.map((c) => [c.n, c]));
  const seen = new Set<number>();
  const note = (text: string | null, company: string | null) => {
    if (!text?.trim()) return null;
    const slug = company && opts.companies.has(company) ? company : null;
    return { text: text.trim(), slug, name: slug ? opts.companies.get(slug)! : null };
  };

  const sections = LIST_SECTIONS.map((key) => {
    const sec = opts.out.sections[key];
    const subs: Record<string, string> = key === "energy" || key === "tech" ? SUBSECTIONS[key] : {};
    const order = Object.keys(subs);
    const items = sec.items.flatMap((it) => {
      const c = byN.get(it.item);
      if (!c || seen.has(it.item)) return []; // invalid or duplicate items never render
      seen.add(it.item);
      // An unknown or missing subsection falls into the section's last one ("Other" or "Frontier tech").
      const subKey = it.sub && subs[it.sub] ? it.sub : order.at(-1);
      const sub = subKey ? subs[subKey] : undefined;
      return [{ rank: subKey ? order.indexOf(subKey) : 0, item: { headline: it.line.trim(), summary: "", source: c.source, url: c.url, context: null, ...(sub ? { sub } : {}), ...(it.deal ? { deal: true } : {}) } }];
    });
    // Group by subsection in display order; the writer's importance order holds within each.
    items.sort((a, b) => a.rank - b.rank);
    return { key, title: SECTION_TITLES[key], synthesis: sec.paragraph.trim() || null, note: note(sec.context, sec.context_company), items: items.map((x) => x.item) };
  });

  // Learn: up to 3 tracked companies named in today's lines or notes, each with its line.
  const learn: DigestContent["learn"] = [];
  for (const key of LIST_SECTIONS) {
    for (const it of opts.out.sections[key].items) {
      const c = byN.get(it.item);
      if (!c || !seen.has(it.item)) continue;
      // Only companies the brief itself names, so a source's passing mention never becomes a Learn link.
      for (const co of findCompanies(it.line, c.companies)) {
        if (learn.length < 3 && !learn.some((l) => l.slug === co.slug)) learn.push({ name: co.name, slug: co.slug, line: it.line.trim() });
      }
    }
  }

  const episodesByN = new Map(opts.episodes.map((e) => [e.n, e]));
  const listen = opts.out.listen.flatMap((l) => {
    const e = episodesByN.get(l.episode);
    return e ? [{ show: e.show, title: e.title, url: e.url, line: l.line.trim() }] : [];
  });

  // Known stories: links come from the candidate by number, and only from its own pool.
  const fromPool = <T extends { item: number; line: string }>(rows: T[], route: "developing" | "read") =>
    rows.flatMap((r) => {
      const c = byN.get(r.item);
      if (!c || c.route !== route || seen.has(r.item)) return [];
      seen.add(r.item);
      return [{ c, r, line: r.line.trim() }];
    });
  const developing = fromPool(opts.out.still_developing ?? [], "developing").map(({ c, r, line }) => ({ line, source: c.source, url: c.url, section: r.section }));
  // Worth the read may pick any candidate (the day's best analysis), never one already shown.
  const reads = (opts.out.worth_reading ?? []).flatMap((r) => {
    const c = byN.get(r.item);
    if (!c || seen.has(r.item) || c.route === "developing") return [];
    seen.add(r.item);
    return [{ headline: c.title, source: c.source, url: c.url, line: r.line.trim() }];
  });

  return {
    date: opts.date,
    kind: "daily",
    format: "list",
    today: opts.out.today.trim(),
    ...(developing.length ? { developing } : {}),
    sections,
    ...(reads.length ? { reads } : {}),
    learn,
    listen,
    warning: opts.warning,
  };
}

/** Markdown and plain text drop the {section} color tags inside Today's bold. */
const untag = (t: string) => t.replace(/\*\*\{\w+\}/g, "**");

export function digestWordCount(d: DigestContent): number {
  const text = [
    d.today,
    ...d.sections.flatMap((s) => [s.synthesis ?? "", s.note?.text ?? "", ...s.items.flatMap((i) => [i.headline, i.summary, i.context?.text ?? "", i.read?.line ?? ""])]),
    ...(d.weekend ?? []).map((x) => x.line),
    ...(d.developing ?? []).map((x) => x.line),
    ...(d.big ?? []).flatMap((b) => [b.text, b.read?.line ?? ""]),
    ...(d.tie ?? []),
    ...(d.reads ?? []).map((r) => r.line),
  ].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

/** Markdown for storage, the RSS of the future, and the /news fallback renderer. */
export function digestMarkdown(d: DigestContent, site: string): string {
  const weekly = d.kind === "weekly";
  const stories = d.format === "stories";
  const out: string[] = [weekly ? (stories ? "## The week in review" : "## The week in one paragraph") : "## Today", untag(d.today), ""];
  const loose = (d.developing ?? []).filter((x) => !x.section);
  if (loose.length) {
    out.push("## Still developing");
    for (const x of loose) out.push(`- ${x.line} [${x.source}](${x.url})`);
    out.push("");
  }
  if (d.big?.length) {
    out.push("## The week's big stories");
    for (const b of d.big) {
      out.push(`**${b.title}** ${b.text}`);
      if (b.read) out.push(`  Best read: [${b.read.headline}](${b.read.url}) ${b.read.source}. ${b.read.line}`);
      out.push("");
    }
  }
  for (const s of d.sections) {
    if (weekly && !s.synthesis) continue;
    out.push(`## ${s.title}`);
    if (s.synthesis) out.push(s.synthesis, "");
    if (s.note) out.push(`Context: ${s.note.text}${s.note.slug ? ` [${s.note.name}](${site}/companies/${s.note.slug})` : ""}`, "");
    if (!weekly && !s.items.length && !(d.developing ?? []).some((x) => x.section === s.key)) out.push("No major moves.", "");
    if (stories) {
      for (const i of s.items) {
        out.push(`### ${i.headline}`, i.summary);
        if (i.read) out.push(`Best read: [${i.read.headline}](${i.read.url}) ${i.read.source}. ${i.read.line}`);
        out.push("");
      }
      continue;
    }
    let sub: string | undefined;
    for (const i of s.items) {
      if (i.sub && i.sub !== sub) out.push(`### ${(sub = i.sub)}`);
      if (d.format === "list") out.push(`- ${i.deal ? "Deal: " : ""}${i.headline} [${i.source}](${i.url})`);
      else out.push(`- **${i.headline}** ${i.summary} [${i.source}](${i.url})`);
      if (i.context) out.push(`  Context: ${i.context.text}${i.context.slug ? ` [${i.context.name}](${site}/companies/${i.context.slug})` : ""}`);
    }
    for (const x of (d.developing ?? []).filter((x) => x.section === s.key)) out.push(`- Update: ${x.line} [${x.source}](${x.url})`);
    out.push("");
  }
  if (d.weekend?.length) {
    out.push("## Since Friday");
    for (const w of d.weekend) out.push(`- ${w.deal ? "Deal: " : ""}${w.line} [${w.source}](${w.url})`);
    out.push("");
  }
  if (d.tie?.length) out.push("## Tie it all together", ...d.tie.flatMap((p) => [p, ""]));
  if (d.reads?.length) {
    out.push("## Worth the read");
    for (const r of d.reads) out.push(`- [${r.headline}](${r.url}) ${r.source}. ${r.line}`);
    out.push("");
  }
  if (d.learn.length) {
    out.push("## Learn");
    for (const l of d.learn) out.push(`- [${l.name}](${site}/companies/${l.slug}): ${l.line}`);
    out.push("");
  }
  if (d.listen.length) {
    out.push(weekly ? "## Worth the listen" : "## Listen");
    for (const l of d.listen) out.push(`- [${l.show}: ${l.title}](${l.url}) ${l.line}`);
    out.push("");
  }
  if (d.warning) out.push(`*${d.warning}*`);
  return out.join("\n").trim();
}
