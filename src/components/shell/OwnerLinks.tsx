import Link from "next/link";
import { cache } from "react";
import { isAllowedEmail } from "@/lib/auth/allowlist";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ActiveNavLink } from "./NavLink";

/**
 * The only session aware parts of the header, rendered inside Suspense so public
 * pages keep their cached static shell. Display only: /admin routes are still
 * protected by proxy.ts and verifyOwner().
 */
const viewerIsOwner = cache(async (): Promise<boolean> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  return isAllowedEmail(email, process.env.ALLOWED_EMAIL ?? "");
});

/** Extra nav tabs for the owner. */
export async function OwnerTabs() {
  if (!(await viewerIsOwner())) return null;
  return (
<ActiveNavLink href="/admin" label="Admin hub" />
  );
}

/** Right side of the header: "Admin" for visitors, "Sign out" for the owner. */
export async function HeaderAccount() {
  if (!(await viewerIsOwner())) {
    return (
      <Link href="/login" className="admin-link">
        Admin
      </Link>
    );
  }
  return (
    <form action="/auth/signout" method="post">
      <button type="submit" className="admin-link">
        Sign out
      </button>
    </form>
  );
}
