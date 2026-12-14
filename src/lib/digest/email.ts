import { escapeHtml as esc } from "../markdown.ts";
import { PUBLISHER_WORDMARKS } from "../../config/publisherWordmarks.ts";
import { publisherOf } from "./publisher.ts";
import type { DigestContent, WriterSection } from "./types.ts";

// Email HTML for the digest: ported from the old newsletterEmail.js, restyled to
// the Enertool vellum look. Inline styles only (email clients strip <style>).
// Every text value is escaped; every link comes from the assembled digest.

const C = {
  page: "#E9E7E0",
  sheet: "#FAF9F5",
  ink: "#181917",
  ink2: "#5E6159",
  muted: "#8A8D84",
  rule: "#E2E0D8",
  accent: "#264E36",
};
const SERIF = "Georgia,'Times New Roman',serif";

/** Section colors, matching theme.css section 10 (the default palette for the palette driven ones). */
export const SECTION_COLORS: Record<WriterSection, string> = {
  energy: "#3E7A4E",
  macro: "#2B4C65",
  tech: "#4D5157",
  deals_people: "#8C5327",
  mexico: "#9C3A30",
  spain_europe: "#B8641F",
  wildcard: "#5B6A75",
};

/** Large serif section title in the section color, with room before the first story. */
const sectionTitle = (t: string, color: string) =>
  `<tr><td style="padding:36px 0 14px;"><div style="border-top:2px solid ${color};padding-top:12px;font-family:${SERIF};font-size:26px;line-height:1.2;color:${color};">${esc(t)}</div></td></tr>`;
const MONO = "'SFMono-Regular',Menlo,Consolas,monospace";

function humanDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

export function digestSubject(d: DigestContent, trial: boolean): string {
  const [y, m, day] = d.date.split("-").map(Number);
  const label = new Date(Date.UTC(y!, m! - 1, day!)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
  return `${trial ? "[Trial] " : ""}Enertool · ${d.kind === "weekly" ? "Weekly · " : ""}${label}`;
}

/** Same box as the web page's .publisher-mark: 22px tall, at most 120px wide. */
/** Optical size per wordmark (Tomas, 2026-11-25): some read too big or too small at the same height. */
const MARK_SCALE: Record<string, number> = { "nytimes.com": 1.1, "axios.com": 0.8, "politico.com": 0.8, "politico.eu": 0.8 };

export function publisherMarkHtml(url: string, source: string, opts: { height?: number; maxWidth?: number; align?: "left" | "right" } = {}): string {
  const { height = 22, maxWidth = 120, align = "right" } = opts;
  const pub = publisherOf(url, source);
  const mark = pub.domain ? PUBLISHER_WORDMARKS[pub.domain] : undefined;
  if (mark) {
    const optical = MARK_SCALE[pub.domain!] ?? 1;
    const scale = Math.min((height * optical) / mark.h, (maxWidth * optical) / mark.w);
    const w = Math.round(mark.w * scale);
    const h = Math.round(mark.h * scale);
    const side = align === "right" ? "margin-left:auto;" : "";
    return `<a href="${esc(url)}" style="text-decoration:none;"><img src="${esc(mark.url)}" width="${w}" height="${h}" alt="${esc(pub.name)}" style="display:block;border:0;width:${w}px;height:${h}px;${side}font-family:${MONO};font-size:10px;color:${C.muted};"></a>`;
  }
  return `<a href="${esc(url)}" style="font-family:${MONO};font-size:${height < 20 ? 9.5 : 10}px;letter-spacing:0.05em;text-transform:uppercase;color:${C.muted};text-decoration:none;">${esc(pub.name)}</a>`;
}

/**
 * Escaped text with the writer's **bold** key phrases, colored by section: today tags each
 * bold with its section (**{energy}...**); a section paragraph's bolds take that section's color.
 */
export function richHtml(text: string, section?: string): string {
  return esc(text).replace(/\*\*(?:\{(\w+)\})?([^*]+)\*\*/g, (_m, key: string | undefined, phrase: string) => {
    const color = SECTION_COLORS[(key ?? section ?? "") as WriterSection] ?? C.ink;
    return `<strong style="color:${color};font-weight:bold;">${phrase}</strong>`;
  });
}

/** Short section names for the weekend lines' color tag. */
const SECTION_LABEL: Partial<Record<WriterSection, string>> = { energy: "Energy", macro: "Macro", tech: "Tech", mexico: "México", spain_europe: "España y Europa", wildcard: "World" };

const label = (t: string) =>
  `<tr><td style="padding:28px 0 10px;border-bottom:1px solid ${C.rule};font-family:${MONO};font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:${C.muted};">${esc(t)}</td></tr>`;

export function digestEmailHtml(d: DigestContent, site: string): string {
  const rows: string[] = [];
  const weekly = d.kind === "weekly";
  const para = (t: string, section?: string) => `<tr><td style="padding:12px 0 4px;font-family:${SERIF};font-size:15.5px;line-height:1.6;color:${C.ink2};">${richHtml(t, section)}</td></tr>`;
  const stories = d.format === "stories";
  if (weekly) rows.push(label(stories ? "The week in review" : "The week in one paragraph"));
  // The weekly intro runs several paragraphs (split on blank lines); the daily's Today is one.
  for (const p of d.today.split(/\n\s*\n/).filter((x) => x.trim())) {
    rows.push(`<tr><td style="padding:${weekly ? "12px" : "0"} 0 ${stories ? "6px" : "18px"};font-family:${SERIF};font-size:${stories ? "17px" : "18px"};line-height:1.6;color:${C.ink};">${richHtml(p.trim())}</td></tr>`);
  }

  // Full width line with the outlet in small caps at its end (a right column left a wide gap).
  const outletTag = (url: string, source: string) =>
    `<a href="${esc(url)}" style="font-family:${MONO};font-size:10px;letter-spacing:0.05em;text-transform:uppercase;color:${C.muted};text-decoration:none;white-space:nowrap;">${esc(publisherOf(url, source).name)}</a>`;
  const updateRow = (x: { line: string; url: string; source: string }, tag: boolean) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.rule};font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.ink2};">${tag ? `<span style="font-family:${MONO};font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:${C.accent};">Update</span> ` : ""}<a href="${esc(x.url)}" style="color:${C.ink2};text-decoration:none;">${esc(x.line)}</a> ${outletTag(x.url, x.source)}</td></tr>`;

  const loose = (d.developing ?? []).filter((x) => !x.section);
  if (loose.length) {
    rows.push(label("Still developing"));
    for (const x of loose) rows.push(updateRow(x, false));
  }
  if (d.big?.length) {
    rows.push(label("The week's big stories"));
    for (const b of d.big) {
      const read = b.read
        ? `<div style="margin-top:6px;font-family:${SERIF};font-size:14.5px;line-height:1.5;color:${C.ink2};"><span style="font-family:${MONO};font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:${C.accent};">Best read</span> <a href="${esc(b.read.url)}" style="color:${C.ink};">${esc(b.read.headline)}</a> <span style="font-family:${MONO};font-size:10px;text-transform:uppercase;color:${C.muted};">${esc(b.read.source)}</span> ${esc(b.read.line)}</div>`
        : "";
      rows.push(`<tr><td style="padding:14px 0;border-bottom:1px solid ${C.rule};"><div style="font-family:${SERIF};font-size:18px;line-height:1.3;color:${C.ink};">${esc(b.title)}</div><div style="margin-top:6px;font-family:${SERIF};font-size:15.5px;line-height:1.6;color:${C.ink2};">${esc(b.text)}</div>${read}</td></tr>`);
    }
  }

  const tag = (t: string) => `<span style="font-family:${MONO};font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:${C.accent};">${t}</span> `;
  for (const s of d.sections) {
    if (weekly && !s.synthesis) continue;
    const color = SECTION_COLORS[s.key] ?? C.ink;
    rows.push(sectionTitle(s.title, color));
    if (s.synthesis) rows.push(para(s.synthesis, s.key));
    // One context note sits between the paragraph and the story lines.
    if (s.note) {
      rows.push(`<tr><td style="padding:10px 0 6px;font-family:${SERIF};font-size:14px;line-height:1.5;color:${C.ink2};">${tag("Context")}${esc(s.note.text)}${
        s.note.slug ? ` <a href="${esc(`${site}/companies/${s.note.slug}`)}" style="color:${C.accent};">${esc(s.note.name ?? "Card")}</a>` : ""
      }</td></tr>`);
    }
    if (stories) {
      // The week's stories: headline, what happened, then the best read, why, and its outlet's mark.
      for (const i of s.items) {
        const read = i.read
          ? `<div style="margin-top:8px;font-family:${SERIF};font-size:14.5px;line-height:1.5;color:${C.ink2};">${tag("Best read")}<a href="${esc(i.read.url)}" style="color:${C.ink};">${esc(i.read.headline)}</a>${i.read.line ? `. ${esc(i.read.line)}` : ""}</div>
          <div style="padding-top:6px;">${publisherMarkHtml(i.read.url, i.read.source, { height: 16, maxWidth: 90, align: "left" })}</div>`
          : "";
        rows.push(`<tr><td style="padding:14px 0 12px;border-bottom:1px solid ${C.rule};">
          <div style="font-family:${SERIF};font-size:18px;line-height:1.3;font-weight:bold;color:${C.ink};">${esc(i.headline)}</div>
          <div style="margin-top:6px;font-family:${SERIF};font-size:15.5px;line-height:1.6;color:${C.ink2};">${esc(i.summary)}</div>${read}
        </td></tr>`);
      }
      continue;
    }
    if (weekly) continue;
    const updates = (d.developing ?? []).filter((x) => x.section === s.key);
    if (!s.items.length && !updates.length) {
      rows.push(`<tr><td style="padding:12px 0;font-family:${SERIF};font-style:italic;font-size:15px;color:${C.muted};">No major moves.</td></tr>`);
      continue;
    }
    let sub: string | undefined;
    for (const i of s.items) {
      if (d.format === "list") {
        // One line per story with the outlet's small mark below it; subsections group the lines.
        if (i.sub && i.sub !== sub) {
          sub = i.sub;
          rows.push(`<tr><td style="padding:20px 0 4px;font-family:${MONO};font-size:13.5px;font-weight:bold;letter-spacing:0.07em;text-transform:uppercase;color:${color};">${esc(sub)}</td></tr>`);
        }
        rows.push(`<tr><td style="padding:10px 0 9px;border-bottom:1px solid ${C.rule};">
          <div style="font-family:${SERIF};font-size:16px;line-height:1.45;color:${C.ink};">${i.deal ? tag("Deal") : ""}<a href="${esc(i.url)}" style="color:${C.ink};text-decoration:none;">${esc(i.headline)}</a></div>
          <div style="padding-top:6px;">${publisherMarkHtml(i.url, i.source, { height: 16, maxWidth: 90, align: "left" })}</div>
        </td></tr>`);
        continue;
      }
      const context = i.context
        ? `<div style="margin-top:6px;font-family:${SERIF};font-size:14px;line-height:1.5;color:${C.ink2};"><span style="font-family:${MONO};font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:${C.accent};">Context</span> ${esc(i.context.text)}${
            i.context.slug ? ` <a href="${esc(`${site}/companies/${i.context.slug}`)}" style="color:${C.accent};">${esc(i.context.name ?? "Card")}</a>` : ""
          }</div>`
        : "";
      rows.push(`<tr><td style="padding:14px 0;border-bottom:1px solid ${C.rule};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td valign="top" style="font-family:${SERIF};font-size:18px;line-height:1.3;"><a href="${esc(i.url)}" style="color:${color};text-decoration:none;">${esc(i.headline)}</a></td>
          <td valign="top" align="right" style="padding-left:14px;padding-top:4px;white-space:nowrap;">${publisherMarkHtml(i.url, i.source)}</td>
        </tr></table>
        <div style="margin-top:6px;font-family:${SERIF};font-size:15.5px;line-height:1.6;color:${C.ink2};">${esc(i.summary)}</div>${context}
      </td></tr>`);
    }
    // Still developing: updates on known stories close their section.
    for (const x of updates) rows.push(updateRow(x, true));
  }

  if (d.weekend?.length) {
    rows.push(sectionTitle("Since Friday", C.ink));
    for (const w of d.weekend) {
      const color = SECTION_COLORS[w.section] ?? C.ink;
      rows.push(`<tr><td style="padding:10px 0 9px;border-bottom:1px solid ${C.rule};">
        <div style="font-family:${SERIF};font-size:16px;line-height:1.45;color:${C.ink};"><span style="font-family:${MONO};font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:${color};">${esc(SECTION_LABEL[w.section] ?? "")}</span> ${w.deal ? tag("Deal") : ""}<a href="${esc(w.url)}" style="color:${C.ink};text-decoration:none;">${esc(w.line)}</a></div>
        <div style="padding-top:6px;">${publisherMarkHtml(w.url, w.source, { height: 16, maxWidth: 90, align: "left" })}</div>
      </td></tr>`);
    }
  }
  if (d.tie?.length) {
    rows.push(label("Tie it all together"));
    for (const p of d.tie) rows.push(para(p));
  }
  if (d.reads?.length) {
    rows.push(label("Worth the read"));
    for (const r of d.reads) {
      rows.push(`<tr><td style="padding:10px 0;font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.ink2};"><a href="${esc(r.url)}" style="color:${C.ink};">${esc(r.headline)}</a> <span style="font-family:${MONO};font-size:10px;text-transform:uppercase;color:${C.muted};">${esc(r.source)}</span> ${esc(r.line)}</td></tr>`);
    }
  }
  if (d.learn.length) {
    rows.push(label("Learn"));
    for (const l of d.learn) {
      rows.push(`<tr><td style="padding:10px 0;font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.ink2};"><a href="${esc(`${site}/companies/${l.slug}`)}" style="color:${C.ink};font-weight:bold;">${esc(l.name)}</a> · ${esc(l.line)}</td></tr>`);
    }
  }
  if (d.listen.length) {
    rows.push(label(weekly ? "Worth the listen" : "Listen"));
    for (const l of d.listen) {
      rows.push(`<tr><td style="padding:10px 0;font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.ink2};"><a href="${esc(l.url)}" style="color:${C.ink};">${esc(l.show)}: ${esc(l.title)}</a> ${esc(l.line)}</td></tr>`);
    }
  }
  if (d.warning) {
    rows.push(`<tr><td style="padding:18px 0 0;font-family:${MONO};font-size:11px;color:${C.muted};">${esc(d.warning)}</td></tr>`);
  }

  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:${C.page};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};padding:28px 10px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;background:${C.sheet};border:1px solid ${C.rule};padding:36px 36px 30px;">
  <tr><td style="padding-bottom:4px;font-family:${SERIF};font-size:20px;color:${C.ink};">Enertool</td></tr>
  <tr><td style="padding-bottom:22px;border-bottom:1px solid ${C.ink};font-family:${MONO};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">${esc(d.kind === "weekly" ? "Weekly roundup" : "Daily brief")} · ${esc(humanDate(d.date))}</td></tr>
  <tr><td style="padding-top:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("\n")}</table></td></tr>
  <tr><td style="padding-top:26px;"><a href="${esc(`${site}/news/${d.date}${d.kind === "weekly" ? "?kind=weekly" : ""}`)}" style="display:inline-block;padding:11px 20px;border:1px solid ${C.ink};font-family:${MONO};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.ink};text-decoration:none;">Read on enertool.app</a></td></tr>
  <tr><td style="padding-top:22px;font-family:${MONO};font-size:10px;color:${C.muted};">Every item links to its original source.</td></tr>
</table></td></tr></table></body></html>`;
}
