"use client";

import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser client acting as the signed in owner (session from cookies). Used only
 * for direct image uploads to Storage, which keeps large files off Vercel's
 * request size limit. Storage policies allow writes only when is_owner().
 */
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
