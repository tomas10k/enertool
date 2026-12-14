import { z } from "zod";
import { slugify } from "@/lib/admin/companySchema";

const blankToNull = (s: string) => (s.trim() === "" ? null : s.trim());
const optionalText = z.string().transform(blankToNull);
const optionalUrl = z.string().transform(blankToNull).pipe(z.url({ protocol: /^https?$/ }).nullable());

export const dealInputSchema = z.object({
  company: z.string().trim().min(1, "Company is required").max(160),
  company_id: z.string().transform(blankToNull).pipe(z.uuid().nullable()),
  amount_usd: z
    .string()
    .transform((s) => s.replace(/[$,\s]/g, ""))
    .transform((s) => (s === "" ? null : Number(s)))
    .refine((n) => n === null || (Number.isFinite(n) && n >= 0), "Enter an amount in USD"),
  round: optionalText,
  investors: z
    .string()
    .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean)),
  announced_on: z.iso.date("Pick a date"),
  source_name: optionalText,
  source_url: optionalUrl,
  hidden: z.literal("on").optional().transform((v) => v === "on"),
});

export const sourceInputSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    slug: z.string().transform(blankToNull),
    kind: z.enum(["rss", "email"]),
    url: optionalUrl,
    sender_match: optionalText,
    include_match: optionalText,
    homepage: optionalUrl,
    language: z.enum(["en", "es"]),
    default_region: optionalText,
    enabled: z.literal("on").optional().transform((v) => v === "on"),
  })
  .refine((s) => s.kind !== "rss" || s.url, { path: ["url"], message: "Feeds need a feed URL" })
  .refine((s) => s.kind !== "email" || s.sender_match, { path: ["sender_match"], message: "Newsletters need a sender address" })
  .transform((s) => ({ ...s, slug: s.slug ? slugify(s.slug) : slugify(s.name) }));

export type DealInput = z.infer<typeof dealInputSchema>;
export type SourceInput = z.infer<typeof sourceInputSchema>;
