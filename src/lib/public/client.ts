import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env.public";

/**
 * Cookie free client acting as the anon role. Used only for public pages, so the
 * results are safe to cache and share between visitors (RLS limits rows and columns).
 */
export function anonClient() {
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Cache tags shared by public reads (cacheTag) and admin writes (updateTag). */
export const TAGS = {
  companies: "companies",
  digests: "digests",
  sources: "sources",
  deals: "deals",
  settings: "settings",
  indicators: "indicators",
  study: "study",
} as const;
