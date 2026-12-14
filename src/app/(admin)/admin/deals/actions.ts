"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/Field";
import { deleteRow, saveRow } from "@/lib/admin/crud";
import { dealInputSchema } from "@/lib/admin/dataSchemas";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** One click hide or show on the public Deals tab (deals from the news go live unreviewed). */
export async function setDealHidden(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const hidden = formData.get("hidden") === "1";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("deals").update({ hidden }).eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(TAGS.deals);
  revalidatePath("/admin/deals");
}

export async function saveDeal(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const res = await saveRow("deals", dealInputSchema, formData, TAGS.deals, id ?? undefined);
  if (res.error || Object.keys(res.fieldErrors).length) return res;
  redirect("/admin/deals");
}

export async function deleteDeal(formData: FormData): Promise<void> {
  await deleteRow("deals", formData, TAGS.deals);
  redirect("/admin/deals");
}
