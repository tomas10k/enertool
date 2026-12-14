"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const optionalNumber = z
  .string()
  .trim()
  .transform((s) => s.replace(/,/g, "").replace(/−/g, "-"))
  .transform((s) => (s === "" ? null : Number(s)))
  .refine((n) => n === null || Number.isFinite(n), "Enter a number");

const indicatorSchema = z.object({
  slug: z.string().regex(/^[a-z0-9_]+$/),
  value: optionalNumber,
  change_value: optionalNumber,
  as_of: z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : s))
    .pipe(z.iso.date().nullable()),
  visible: z.literal("on").optional().transform((v) => v === "on"),
  explainer: z
    .string()
    .trim()
    .max(280, "Keep it to one line (280 characters)")
    .transform((s) => (s === "" ? null : s)),
});

export async function updateIndicator(formData: FormData): Promise<void> {
  await verifyOwner();
  const { slug, ...fields } = indicatorSchema.parse(Object.fromEntries(formData));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("indicators").update(fields).eq("slug", slug);
  if (error) throw new Error(error.message);
  updateTag(TAGS.indicators);
}
