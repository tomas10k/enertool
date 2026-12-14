"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { matchCompany } from "@/lib/companies/match";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Approve or reject a proposed company. Approving also links its deals from the news
 * (same company name, not yet linked) so the Deals tab shows its logo and card link.
 * Rejected companies stay in the table so they are never proposed again.
 */
export async function reviewProposal(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const decision = z.enum(["approved", "rejected"]).parse(formData.get("decision"));
  const supabase = await createSupabaseServerClient();
  const { data: company, error } = await supabase
    .from("companies")
    .update({ status: decision, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "proposed")
    .select("id, name")
    .single();
  if (error) throw new Error(error.message);

  if (decision === "approved" && company) {
    const { data: deals } = await supabase.from("deals").select("id, company").is("company_id", null);
    const ids = (deals ?? []).filter((d) => matchCompany(d.company, [company])).map((d) => d.id);
    if (ids.length) await supabase.from("deals").update({ company_id: company.id }).in("id", ids);
  }
  updateTag(TAGS.companies);
  updateTag(TAGS.deals);
  revalidatePath("/admin/proposals");
  revalidatePath("/admin");
}
