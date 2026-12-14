// Matching company names from the news against the tracker. Conservative on purpose:
// a wrong link would attach a deal or a last round to the wrong company.

const LEGAL = /\b(incorporated|inc|corporation|corp|company|co|llc|ltd|limited|plc|gmbh|ag|sa|sas|bv|nv|holdings?)\b\.?/gi;
const GENERIC = new Set(["energy", "power", "technologies", "technology", "systems", "labs", "group", "solutions", "industries", "global"]);

/** Lowercase, accents off, legal suffixes and punctuation removed. */
export function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(LEGAL, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The normalized name without trailing generic words ("fervo energy" -> "fervo"). */
export function coreName(name: string): string {
  const words = normalizeName(name).split(" ").filter(Boolean);
  while (words.length > 1 && GENERIC.has(words[words.length - 1]!)) words.pop();
  return words.join(" ");
}

/** The tracked company this name refers to, or null. Exact normalized match first, then core names (4+ letters). */
export function matchCompany<T extends { name: string }>(name: string | null | undefined, companies: T[]): T | null {
  if (!name?.trim()) return null;
  const n = normalizeName(name);
  const exact = companies.find((c) => normalizeName(c.name) === n);
  if (exact) return exact;
  const core = coreName(name);
  if (core.length < 4) return null;
  return companies.find((c) => coreName(c.name) === core) ?? null;
}
