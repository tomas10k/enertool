import { usState, valuationBand } from "./importClean.ts";

// Pure filtering and sorting for the public company table (runs in the browser).

export interface TableCompany {
  slug: string;
  name: string;
  website: string | null;
  logo_path: string | null;
  category: string;
  what_they_do: string | null;
  pitchbook_industry: string | null;
  hq_location: string | null;
  country: string | null;
  valuation_usd_m: number | null;
  last_round_type: string | null;
  last_round_date: string | null;
  last_round_amount_usd: number | null;
}

export interface TableFilters {
  q: string;
  country: string;
  state: string;
  category: string;
  industry: string;
  band: string;
  hasRound: boolean;
}

export const EMPTY_FILTERS: TableFilters = { q: "", country: "", state: "", category: "", industry: "", band: "", hasRound: false };

export const SORT_KEYS = ["name", "category", "pitchbook_industry", "hq_location", "country", "valuation_usd_m", "last_round_date", "last_round_amount_usd"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const VALUATION_BANDS = ["Over $5B", "$1B to $5B", "$250M to $1B", "Under $250M", "Unknown"] as const;

export function filterCompanies(rows: TableCompany[], f: TableFilters): TableCompany[] {
  const q = f.q.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q) || (r.what_they_do ?? "").toLowerCase().includes(q)) &&
      (!f.country || r.country === f.country) &&
      (!f.state || usState(r.hq_location) === f.state) &&
      (!f.category || r.category === f.category) &&
      (!f.industry || r.pitchbook_industry === f.industry) &&
      (!f.band || valuationBand(r.valuation_usd_m === null ? null : Number(r.valuation_usd_m)) === f.band) &&
      (!f.hasRound || !!r.last_round_date || !!r.last_round_type),
  );
}

/** Sorts a copy. Empty values always go last, whatever the direction. */
export function sortCompanies(rows: TableCompany[], key: SortKey, dir: "asc" | "desc"): TableCompany[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    const ea = va === null || va === undefined || va === "";
    const eb = vb === null || vb === undefined || vb === "";
    if (ea || eb) return ea === eb ? a.name.localeCompare(b.name) : ea ? 1 : -1;
    const cmp = typeof va === "number" || typeof vb === "number" ? Number(va) - Number(vb) : String(va).localeCompare(String(vb));
    return cmp === 0 ? a.name.localeCompare(b.name) : cmp * sign;
  });
}

/** Distinct non empty values of a column, sorted, for filter menus. */
export function optionsFor(rows: TableCompany[], pick: (r: TableCompany) => string | null): string[] {
  return [...new Set(rows.map(pick).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
}

/** $15,500M -> "$15.5B", $347M -> "$347M". */
export function formatValuationM(usdM: number | null): string {
  if (usdM === null || usdM === undefined) return "";
  const n = Number(usdM);
  return n >= 1000 ? `$${Number((n / 1000).toFixed(1))}B` : `$${Math.round(n)}M`;
}
