"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { serverEnv } from "@/config/env.server";
import { verifyOwner } from "@/lib/auth/dal";
import { digestEmailHtml, digestSubject } from "@/lib/digest/email";
import type { DigestContent } from "@/lib/digest/types";
import { TAGS } from "@/lib/public/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const id = z.uuid();
const SITE = "https://enertool.app";

function refresh(digestId: string) {
  updateTag(TAGS.digests);
  revalidatePath("/admin/digests");
  revalidatePath(`/admin/digests/${digestId}`);
}

/** Publish or unpublish on /news (spec: every digest has an unpublish toggle). */
export async function togglePublished(formData: FormData): Promise<void> {
  await verifyOwner();
  const digestId = id.parse(formData.get("id"));
  const publish = formData.get("publish") === "1";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("digests").update({ published_at: publish ? new Date().toISOString() : null }).eq("id", digestId);
  if (error) throw new Error(error.message);
  refresh(digestId);
}

async function send(digestId: string, prefix: string): Promise<string> {
  if (!serverEnv.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set on Vercel.");
  const supabase = await createSupabaseServerClient();
  const [{ data: digest }, { data: settings }] = await Promise.all([
    supabase.from("digests").select("content, trial").eq("id", digestId).single(),
    supabase.from("settings").select("digest_recipient").limit(1).single(),
  ]);
  if (!digest?.content || !settings) throw new Error("Digest has no structured content.");
  const content = digest.content as DigestContent;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${serverEnv.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Enertool <news@enertool.app>", to: [settings.digest_recipient], subject: `${prefix}${digestSubject(content, digest.trial)}`, html: digestEmailHtml(content, SITE) }),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !json.id) throw new Error(`Resend ${res.status}: ${json.message ?? "unknown error"}`);
  return json.id;
}

/** Email a copy marked [Test]; nothing about the digest changes. */
export async function sendTest(formData: FormData): Promise<void> {
  await verifyOwner();
  await send(id.parse(formData.get("id")), "[Test] ");
}

/** Send the digest again (for example after a failed delivery) and record the new email id. */
export async function resend(formData: FormData): Promise<void> {
  await verifyOwner();
  const digestId = id.parse(formData.get("id"));
  const emailId = await send(digestId, "");
  const supabase = await createSupabaseServerClient();
  await supabase.from("digests").update({ sent_at: new Date().toISOString(), email_id: emailId }).eq("id", digestId);
  refresh(digestId);
}
