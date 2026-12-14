"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/components/admin/Field";
import { deleteRow, saveRow, setFlag } from "@/lib/admin/crud";
import { sourceInputSchema } from "@/lib/admin/dataSchemas";
import { TAGS } from "@/lib/public/client";

export async function saveSource(id: string | null, _prev: FormState, formData: FormData): Promise<FormState> {
  const res = await saveRow("sources", sourceInputSchema, formData, TAGS.sources, id ?? undefined);
  if (res.error || Object.keys(res.fieldErrors).length) return res;
  redirect("/admin/sources");
}

export async function toggleSource(formData: FormData): Promise<void> {
  await setFlag("sources", "enabled", formData, TAGS.sources);
}

export async function deleteSource(formData: FormData): Promise<void> {
  await deleteRow("sources", formData, TAGS.sources);
  redirect("/admin/sources");
}
