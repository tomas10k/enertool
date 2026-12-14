import { slugify } from "../admin/companySchema.ts";

// Cleaning for PitchBook screen rows. PitchBook disambiguates duplicate names with a
// trailing parenthetical ("Torus (Energy Storage)", "Last Energy (United States)").

export interface PitchbookRow {
  name: string;
  valuationUsdM: number | null;
  industry: string | null;
  hq: string | null;
  country: string | null;
}

export function cleanCompanyName(raw: string): { name: string; qualifier: string | null } {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  const m = trimmed.match(/^(.*\S)\s*\(([^()]+)\)$/);
  return m ? { name: m[1]!, qualifier: m[2]! } : { name: trimmed, qualifier: null };
}

/** "Austin, TX" -> "TX"; "Berlin, Germany" -> null (not a US state). */
export function usState(hq: string | null): string | null {
  const m = (hq ?? "").match(/,\s*([A-Z]{2})$/);
  return m ? m[1]! : null;
}

/**
 * Unique slugs: the clean name, or name plus city (then qualifier) when two rows
 * clean to the same name (e.g. "Fuse Energy" vs "Fuse").
 */
export function assignSlugs(rows: PitchbookRow[], taken: Set<string> = new Set()): string[] {
  const used = new Set(taken);
  return rows.map((r) => {
    const { name, qualifier } = cleanCompanyName(r.name);
    const city = (r.hq ?? "").split(",")[0]?.trim() ?? "";
    for (const candidate of [slugify(name), slugify(`${name} ${city}`), slugify(`${name} ${qualifier ?? ""} ${city}`)]) {
      if (candidate && !used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
    let i = 2;
    while (used.has(`${slugify(name)}-${i}`)) i++;
    used.add(`${slugify(name)}-${i}`);
    return `${slugify(name)}-${i}`;
  });
}

export function valuationBand(usdM: number | null): string {
  if (usdM === null || usdM === undefined) return "Unknown";
  if (usdM < 250) return "Under $250M";
  if (usdM < 1000) return "$250M to $1B";
  if (usdM < 5000) return "$1B to $5B";
  return "Over $5B";
}
