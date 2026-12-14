import { z } from "zod";

// Must match the companies.category check constraint in migration 3.
export const COMPANY_CATEGORIES = [
  "geothermal",
  "nuclear",
  "fusion",
  "long duration storage",
  "thermal storage",
  "home storage and VPP",
  "batteries and materials",
  "solar",
  "wind",
  "hydrogen and fuels",
  "renewable developer and IPP",
  "grid hardware",
  "grid software",
  "energy software",
  "data center developer",
  "power equipment",
  "compute and chips",
  "AI and software",
  "other",
] as const;

export const COMPANY_STATUSES = ["proposed", "approved", "rejected"] as const;

const optionalUrl = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .pipe(z.url({ protocol: /^https?$/ }).nullable());

const optionalText = z.string().trim().max(200).optional().transform((v) => v || null);
const optionalNumber = z
  .string()
  .optional()
  .transform((v) => (v ?? "").replace(/[$,\s]/g, ""))
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((n) => n === null || (Number.isFinite(n) && n >= 0), "Enter a number");
const optionalDate = z.string().optional().transform((v) => v || null).pipe(z.iso.date().nullable());

export const companyInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  website: optionalUrl,
  category: z.enum(COMPANY_CATEGORIES),
  what_they_do: z.string().trim().max(1200).transform((v) => v || null),
  how_it_works: z.string().trim().max(2000).transform((v) => v || null),
  status: z.enum(COMPANY_STATUSES),
  pitchbook_industry: optionalText,
  hq_location: optionalText,
  country: optionalText,
  valuation_usd_m: optionalNumber,
  valuation_source: optionalText,
  valuation_as_of: optionalDate,
  last_round_type: optionalText,
  last_round_date: optionalDate,
  last_round_amount_usd: optionalNumber,
  total_raised_usd: optionalNumber,
});
export type CompanyInput = z.infer<typeof companyInputSchema>;

/** "Commonwealth Fusion Systems" -> "commonwealth-fusion-systems" (URL slug, not user facing copy). */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
