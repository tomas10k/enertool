"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { removeAsset, verifyUpload } from "@/lib/admin/storageServer";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { BACKGROUND_TABS, PALETTES } from "@/lib/public/settings";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function currentBackgrounds(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data } = await supabase.from("site_settings").select("backgrounds").eq("id", true).single();
  return (data?.backgrounds ?? {}) as Record<string, string | null>;
}

export async function setPalette(formData: FormData): Promise<void> {
  await verifyOwner();
  const palette = z.enum(PALETTES).parse(formData.get("palette"));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("site_settings").update({ palette }).eq("id", true);
  if (error) throw new Error(error.message);
  updateTag(TAGS.settings);
}

export async function setBackground(tab: string, path: string): Promise<{ error: string | null }> {
  await verifyOwner();
  const t = z.enum(BACKGROUND_TABS).parse(tab);
  const supabase = await createSupabaseServerClient();
  const problem = await verifyUpload(supabase, "backgrounds", path);
  if (problem) return { error: problem };

  const backgrounds = await currentBackgrounds(supabase);
  const old = backgrounds[t];
  const { error } = await supabase.from("site_settings").update({ backgrounds: { ...backgrounds, [t]: path } }).eq("id", true);
  if (error) return { error: error.message };
  if (old && old !== path) await removeAsset(supabase, old);
  updateTag(TAGS.settings);
  return { error: null };
}

export async function clearBackground(formData: FormData): Promise<void> {
  await verifyOwner();
  const t = z.enum(BACKGROUND_TABS).parse(formData.get("tab"));
  const supabase = await createSupabaseServerClient();
  const backgrounds = await currentBackgrounds(supabase);
  const old = backgrounds[t];
  const { error } = await supabase.from("site_settings").update({ backgrounds: { ...backgrounds, [t]: null } }).eq("id", true);
  if (error) throw new Error(error.message);
  await removeAsset(supabase, old);
  updateTag(TAGS.settings);
}
