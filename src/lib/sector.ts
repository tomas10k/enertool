import type { COMPANY_CATEGORIES } from "@/lib/admin/companySchema";

export type Sector = "cleantech" | "ai" | "grid";
type Category = (typeof COMPANY_CATEGORIES)[number];

// Each company category maps to one of the palette's three ink accents.
const SECTOR_BY_CATEGORY: Record<Category, Sector> = {
  geothermal: "cleantech",
  nuclear: "cleantech",
  fusion: "cleantech",
  "thermal storage": "cleantech",
  "batteries and materials": "cleantech",
  "hydrogen and fuels": "cleantech",
  "renewable developer and IPP": "cleantech",
  "energy software": "grid",
  "long duration storage": "cleantech",
  "home storage and VPP": "cleantech",
  solar: "cleantech",
  wind: "cleantech",
  "grid hardware": "grid",
  "grid software": "grid",
  "power equipment": "grid",
  "data center developer": "ai",
  "compute and chips": "ai",
  "AI and software": "ai",
  other: "grid",
};

export function sectorOf(category: string): Sector {
  return SECTOR_BY_CATEGORY[category as Category] ?? "grid";
}

/** CSS class for the palette ink of a category, e.g. "ink-cleantech". */
export function inkClass(category: string): string {
  return `ink-${sectorOf(category)}`;
}
