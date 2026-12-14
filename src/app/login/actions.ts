"use server";

import { redirect } from "next/navigation";
import { serverEnv } from "@/config/env.server";
import { safeNext } from "@/lib/auth/safeNext";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Starts Google OAuth (PKCE). The allowlist is enforced in /auth/callback and verifyOwner(). */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = safeNext(String(formData.get("next") ?? ""));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${serverEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) {
    console.error("[login] signInWithOAuth failed:", error?.status, error?.code);
    redirect("/login?error=oauth_failed");
  }
  redirect(data.url);
}
