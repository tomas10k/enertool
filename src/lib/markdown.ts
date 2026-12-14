// Small Markdown to HTML converter for digest bodies. Ported from the old
// server/lib/markdownToHtml.js, now typed, with two output modes:
//   "web"   plain tags, styled by the .digest CSS in globals.css
//   "email" inline styles so the markup survives email client CSS stripping
// Supports ## and ### headings, paragraphs, - * and 1. lists, **bold**, *italic*,
// `code` and [text](https://url) links. All text is escaped; only http(s) links render.

export type MarkdownMode = "web" | "email";

const EMAIL_STYLE = {
  h2: "font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600;letter-spacing:-0.02em;margin:32px 0 12px;line-height:1.2;color:#161616;",
  h3: "font-family:Georgia,'Times New Roman',serif;font-size:17px;margin:20px 0 8px;letter-spacing:-0.01em;color:#161616;",
  ul: "padding-left:22px;margin:8px 0 22px;color:#222;",
  ol: "padding-left:22px;margin:8px 0 22px;color:#222;",
  li: "margin-bottom:8px;line-height:1.55;",
  p: "margin:0 0 16px;line-height:1.65;font-size:15.5px;color:#222;",
  a: "color:#161616;text-decoration:underline;text-underline-offset:2px;text-decoration-color:rgba(0,0,0,0.35);",
  code: "font-family:Menlo,Consolas,monospace;font-size:0.92em;background:rgba(0,0,0,0.05);padding:0.05em 0.3em;border-radius:3px;",
} as const;

type Tag = keyof typeof EMAIL_STYLE;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function open(tag: Tag, mode: MarkdownMode, extra = ""): string {
  const style = mode === "email" ? ` style="${EMAIL_STYLE[tag]}"` : "";
  return `<${tag}${extra}${style}>`;
}

function renderEmphasis(text: string, mode: MarkdownMode): string {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, (_m, code: string) => `${open("code", mode)}${code}</code>`);
}

export function renderInline(text: string, mode: MarkdownMode): string {
  const re = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(re)) {
    out += renderEmphasis(text.slice(last, m.index), mode);
    const rel = mode === "web" ? ' rel="noopener noreferrer nofollow" target="_blank"' : "";
    out += `${open("a", mode, ` href="${escapeHtml(m[2]!)}"${rel}`)}${escapeHtml(m[1]!)}</a>`;
    last = m.index + m[0].length;
  }
  return out + renderEmphasis(text.slice(last), mode);
}

const SPECIAL = /^(##\s+|###\s+|[-*]\s+|\d+\.\s+)/;

export function markdownToHtml(md: string | null | undefined, mode: MarkdownMode = "web"): string {
  if (!md) return "";
  const lines = md.split("\n");
  const out: string[] = [];
  let i = 0;

  const list = (tag: "ul" | "ol", marker: RegExp) => {
    const items: string[] = [];
    while (i < lines.length && marker.test(lines[i]!)) {
      items.push(`${open("li", mode)}${renderInline(lines[i]!.replace(marker, ""), mode)}</li>`);
      i++;
    }
    out.push(`${open(tag, mode)}${items.join("")}</${tag}>`);
  };

  while (i < lines.length) {
    const line = lines[i]!;
    if (/^###\s+/.test(line)) {
      out.push(`${open("h3", mode)}${renderInline(line.replace(/^###\s+/, ""), mode)}</h3>`);
      i++;
    } else if (/^##\s+/.test(line)) {
      out.push(`${open("h2", mode)}${renderInline(line.replace(/^##\s+/, ""), mode)}</h2>`);
      i++;
    } else if (/^[-*]\s+/.test(line)) {
      list("ul", /^[-*]\s+/);
    } else if (/^\d+\.\s+/.test(line)) {
      list("ol", /^\d+\.\s+/);
    } else if (line.trim() === "") {
      i++;
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== "" && !SPECIAL.test(lines[i]!)) {
        para.push(lines[i]!);
        i++;
      }
      out.push(`${open("p", mode)}${renderInline(para.join(" "), mode)}</p>`);
    }
  }
  return out.join("\n");
}
