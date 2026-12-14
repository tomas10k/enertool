import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serverEnv } from "@/config/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAllowedEmail } from "./allowlist";

export interface Owner {
  userId: string;
  email: string;
}

/**
 * Authoritative auth check. Verifies the session with the Supabase Auth server
 * (getUser, not just cookie claims) and enforces the single email allowlist.
 * Call it from every page, route handler and server action that touches data.
 */
export const verifyOwner = cache(async (): Promise<Owner> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user) redirect("/login");
  if (!isAllowedEmail(user.email, serverEnv.ALLOWED_EMAIL)) {
    await supabase.auth.signOut();
    redirect("/login?error=not_allowed");
  }
  return { userId: user.id, email: user.email! };
});

/**
 * The owner if signed in, else null, without redirecting. For public pages that
 * add owner only parts (Study progress). Same verification as verifyOwner.
 */
export const viewerOwner = cache(async (): Promise<Owner | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user || !isAllowedEmail(user.email, serverEnv.ALLOWED_EMAIL)) return null;
  return { userId: user.id, email: user.email! };
});
