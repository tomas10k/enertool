"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Retry = resolve the dead letter. The next run picks the item up again: sort
 * skips only items with an open dead letter, and an email that failed before it
 * was stored is simply read again.
 */
export async function retryDeadLetter(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("dead_letters").update({ resolved_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/health");
}
