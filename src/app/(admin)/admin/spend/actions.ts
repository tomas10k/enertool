"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const budgetSchema = z.object({
  provider: z.enum(["jev", "claude"]),
  credit_loaded_usd: z.coerce.number().min(0).max(100_000),
  alert_threshold_usd: z.coerce.number().min(0).max(10_000),
});

/** Credit loaded (total ever, entered by hand) and the alert threshold, per provider. */
export async function saveBudget(formData: FormData): Promise<void> {
  const owner = await verifyOwner();
  const input = budgetSchema.parse(Object.fromEntries(formData));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("budgets").upsert({ user_id: owner.userId, ...input }, { onConflict: "user_id,provider" });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/spend");
  revalidatePath("/admin");
}
