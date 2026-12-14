// Pure helpers for Gmail API message payloads (users.messages.get, format=full).

export interface GmailPart {
  mimeType?: string;
  headers?: { name: string; value: string }[];
  body?: { data?: string; size?: number };
  parts?: GmailPart[];
}

export interface ParsedMessage {
  from: string;
  fromAddress: string;
  subject: string;
  date: string | null;
  html: string | null;
  text: string | null;
}

export function decodeBase64Url(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function header(part: GmailPart, name: string): string {
  return part.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function findBody(part: GmailPart, mime: string): string | null {
  if (part.mimeType === mime && part.body?.data) return decodeBase64Url(part.body.data);
  for (const child of part.parts ?? []) {
    const found = findBody(child, mime);
    if (found) return found;
  }
  return null;
}

/** "Heatmap AM <am@heatmap.news>" -> "am@heatmap.news" (lowercase). */
export function emailAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1]! : from).trim().toLowerCase();
}

export function parseMessage(payload: GmailPart, internalDate?: string): ParsedMessage {
  const from = header(payload, "From");
  const dateHeader = header(payload, "Date");
  const parsedDate = internalDate ? new Date(Number(internalDate)) : dateHeader ? new Date(dateHeader) : null;
  return {
    from,
    fromAddress: emailAddress(from),
    subject: header(payload, "Subject"),
    date: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null,
    html: findBody(payload, "text/html"),
    text: findBody(payload, "text/plain"),
  };
}

/**
 * A source's sender_match is an exact address ("am@heatmap.news") or a domain
 * ("@heatmap.news" or "heatmap.news", which also matches subdomains).
 */
export function senderMatches(address: string, senderMatch: string): boolean {
  const addr = address.toLowerCase();
  const rule = senderMatch.trim().toLowerCase();
  if (!rule) return false;
  if (rule.includes("@") && !rule.startsWith("@")) return addr === rule;
  const domain = rule.replace(/^@/, "");
  const addrDomain = addr.split("@")[1] ?? "";
  return addrDomain === domain || addrDomain.endsWith(`.${domain}`);
}

/**
 * A source's include_match ("Energy Source|Moral Money") limits which issues from a
 * shared sender are used: the sender name or subject must contain one of the names.
 * Empty or null means every issue from that sender is used.
 */
export function includeMatches(senderAndSubject: string, includeMatch: string | null | undefined): boolean {
  const names = (includeMatch ?? "").split("|").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!names.length) return true;
  const hay = senderAndSubject.toLowerCase();
  return names.some((n) => hay.includes(n));
}

/** Gmail search clause for a list of sender_match rules: from:(a OR b OR c). */
export function senderQuery(senderMatches: string[]): string | null {
  const terms = [...new Set(senderMatches.map((s) => s.trim().replace(/^@/, "").replace(/[\s()"]/g, "")).filter(Boolean))];
  return terms.length ? `from:(${terms.join(" OR ")})` : null;
}
