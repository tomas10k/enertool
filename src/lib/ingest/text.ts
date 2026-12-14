import { createHash } from "node:crypto";

// Text cleanup ported from the old server/lib/rssFetcher.js, plus content hashing.

/** Replace control characters (NUL and other C0/C1 controls) that Postgres rejects. */
export function stripControlChars(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out += c < 32 || (c >= 127 && c <= 159) ? " " : s[i];
  }
  return out;
}

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", quot: '"', "#39": "'", apos: "'", lt: "<", gt: ">", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", mdash: "—", ndash: "–" };

/** Strip tags, decode common entities, collapse whitespace. */
export function cleanText(s: string): string {
  return stripControlChars(
    String(s)
      .replace(/<[^>]+>/g, " ")
      .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, (m, e: string) => {
        if (e.startsWith("#x")) return String.fromCodePoint(parseInt(e.slice(2), 16));
        if (e.startsWith("#") && e !== "#39") return String.fromCodePoint(parseInt(e.slice(1), 10));
        return ENTITIES[e.toLowerCase()] ?? m;
      }),
  )
    .replace(/[​-‍⁠﻿͏­]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** sha256 over normalized title + excerpt: catches the same story under different URLs. */
export function contentHash(title: string, excerpt: string): string {
  const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return createHash("sha256").update(`${norm(title)}\n${norm(excerpt).slice(0, 400)}`).digest("hex");
}

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.6 ? space : max)}…`;
}
