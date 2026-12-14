import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/config/env.server";
import { isAllowedEmail } from "@/lib/auth/allowlist";
import { safeNext } from "@/lib/auth/safeNext";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// OAuth landing: exchange the PKCE code for a session, then enforce the allowlist.
export async function GET(request: NextRequest) {
  const site = serverEnv.NEXT_PUBLIC_SITE_URL;
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  if (!code) return NextResponse.redirect(`${site}/login?error=link_invalid`);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${site}/login?error=link_invalid`);

  if (!isAllowedEmail(data.user.email, serverEnv.ALLOWED_EMAIL)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${site}/login?error=not_allowed`);
  }
  return NextResponse.redirect(`${site}${next}`);
}
