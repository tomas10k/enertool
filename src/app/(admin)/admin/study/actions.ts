"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const input = z.object({ id: z.uuid(), op: z.enum(["retire", "unflag", "restore"]) });

/** Retire a question (gone from Study for good), clear a flag, or bring a retired one back. */
export async function updateQuestion(formData: FormData): Promise<void> {
  await verifyOwner();
  const { id, op } = input.parse({ id: formData.get("id"), op: formData.get("op") });
  const patch =
    op === "retire" ? { status: "retired", flagged_at: null } : op === "unflag" ? { flagged_at: null } : { status: "approved", flagged_at: null };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("study_questions").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(TAGS.study);
  revalidatePath("/admin/study");
}

const factInput = z.object({ id: z.uuid(), op: z.enum(["approve", "dismiss"]) });

/** Approve a proposed Learn fact (it goes live and retires the one it replaces) or dismiss it. */
export async function reviewFact(formData: FormData): Promise<void> {
  await verifyOwner();
  const { id, op } = factInput.parse({ id: formData.get("id"), op: formData.get("op") });
  const supabase = await createSupabaseServerClient();
  const { data: fact, error: readError } = await supabase.from("learn_facts").select("id, status, replaces").eq("id", id).single();
  if (readError) throw new Error(readError.message);
  if (fact.status !== "proposed") return;
  if (op === "approve" && fact.replaces) {
    const { error } = await supabase.from("learn_facts").update({ status: "retired" }).eq("id", fact.replaces);
    if (error) throw new Error(error.message);
  }
  const { error } = await supabase.from("learn_facts").update({ status: op === "approve" ? "live" : "dismissed" }).eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(TAGS.study);
  revalidatePath("/admin/study");
}
