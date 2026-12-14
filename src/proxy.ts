import { NextResponse, type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/auth/allowlist";
import { refreshSession } from "@/lib/supabase/proxySession";

// Public pages pass through (their data is cached; only the nav's owner tabs read
// the session, inside Suspense). /admin/** gets an optimistic gate; verifyOwner()
// in every admin page and server action is the authoritative check.

export async function proxy(request: NextRequest) {
  const { response, email } = await refreshSession(request);
  const signedIn = email !== null && isAllowedEmail(email, process.env.ALLOWED_EMAIL ?? "");
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/admin") && !signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = email ? "?error=not_allowed" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  if (pathname === "/login" && signedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

// Runs on every page (not static assets) so the session cookie stays fresh and
// the nav can show the owner tabs on public pages too. Redirects only for /admin and /login.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
