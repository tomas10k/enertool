"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/Field";
import { companyInputSchema, COMPANY_STATUSES, slugify } from "@/lib/admin/companySchema";
import { removeAsset, verifyUpload } from "@/lib/admin/storageServer";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Every action: verifyOwner first, Zod parse, write through the session client
// (RLS enforces is_owner again), then expire the public caches. Deals embed
// company logos, so company changes expire the deals cache too.

function expire() {
  updateTag(TAGS.companies);
  updateTag(TAGS.deals);
}

function invalid(error: z.ZodError): FormState {
  return { error: "Fix the highlighted fields.", fieldErrors: z.flattenError(error).fieldErrors };
}

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  await verifyOwner();
  const parsed = companyInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("companies")
    .insert({ ...parsed.data, slug: slugify(parsed.data.name), description_status: parsed.data.what_they_do ? "edited" : "missing" })
    .select("id")
    .single();
  if (error) return { error: error.code === "23505" ? "A company with that name already exists." : error.message, fieldErrors: {} };

  expire();
  // Land on the edit page so the logo can be checked or uploaded right away.
  redirect(`/admin/companies/${data.id}`);
}

export async function updateCompany(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await verifyOwner();
  const parsed = companyInputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("companies")
    // Saving by hand means Tomas reviewed it: description counts as edited, identity flag clears.
    .update({
      ...parsed.data,
      description_status: parsed.data.what_they_do ? "edited" : "missing",
      identity_flag: null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", z.uuid().parse(id));
  if (error) return { error: error.message, fieldErrors: {} };

  expire();
  redirect("/admin/companies");
}

export async function setCompanyStatus(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const status = z.enum(COMPANY_STATUSES).parse(formData.get("status"));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("companies").update({ status, reviewed_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
  expire();
}

export async function setCompanyLogo(id: string, path: string): Promise<{ error: string | null }> {
  await verifyOwner();
  const companyId = z.uuid().parse(id);
  const supabase = await createSupabaseServerClient();
  const problem = await verifyUpload(supabase, "logos", path);
  if (problem) return { error: problem };

  const { data: before } = await supabase.from("companies").select("logo_path").eq("id", companyId).single();
  const { error } = await supabase.from("companies").update({ logo_path: path }).eq("id", companyId);
  if (error) return { error: error.message };
  if (before?.logo_path && before.logo_path !== path) await removeAsset(supabase, before.logo_path);
  expire();
  return { error: null };
}

export async function clearCompanyLogo(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();
  const { data: before } = await supabase.from("companies").select("logo_path").eq("id", id).single();
  const { error } = await supabase.from("companies").update({ logo_path: null }).eq("id", id);
  if (error) throw new Error(error.message);
  await removeAsset(supabase, before?.logo_path);
  expire();
}

export async function deleteCompany(formData: FormData): Promise<void> {
  await verifyOwner();
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();
  const { data: before } = await supabase.from("companies").select("logo_path").eq("id", id).single();
  const { error } = await supabase.from("companies").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await removeAsset(supabase, before?.logo_path);
  expire();
  redirect("/admin/companies");
}
