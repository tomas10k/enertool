import "server-only";
import { updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/Field";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Shared owner write path for admin tables: verifyOwner, Zod parse, write via
// the session client (RLS checks is_owner again), then expire the public cache.

type Table = "deals" | "sources" | "companies";

export async function saveRow<S extends z.ZodType>(
  table: Table,
  schema: S,
  formData: FormData,
  tag: string,
  id?: string,
): Promise<FormState> {
  await verifyOwner();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Fix the highlighted fields.", fieldErrors: z.flattenError(parsed.error).fieldErrors as FormState["fieldErrors"] };
  }

  const supabase = await createSupabaseServerClient();
  const row = parsed.data as Record<string, unknown>;
  const { error } = id
    ? await supabase.from(table).update(row).eq("id", z.uuid().parse(id))
    : await supabase.from(table).insert(row);
  if (error) {
    return { error: error.code === "23505" ? "That already exists (duplicate name or slug)." : error.message, fieldErrors: {} };
  }
  updateTag(tag);
  return { error: null, fieldErrors: {} };
}

export async function deleteRow(table: Table, formData: FormData, tag: string): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(tag);
}

export async function setFlag(table: Table, column: "enabled" | "hidden", formData: FormData, tag: string): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const value = formData.get("value") === "true";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from(table).update({ [column]: value }).eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(tag);
}
