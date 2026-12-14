import { Suspense } from "react";
import { signInWithGoogle } from "./actions";

export const metadata = { title: "Admin sign in · Enertool" };

const ERRORS: Record<string, string> = {
  not_allowed: "That Google account cannot access the admin hub.",
  link_invalid: "Sign in did not complete. Try again.",
  oauth_failed: "Could not reach Google sign in. Try again in a minute.",
};

async function LoginBody({ searchParams }: PageProps<"/login">) {
  const { error, next } = await searchParams;
  const message = typeof error === "string" ? ERRORS[error] : undefined;
  return (
    <>
      {message && <p className="mb-4 text-sm text-destructive">{message}</p>}
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={typeof next === "string" ? next : "/admin"} />
        <button
          type="submit"
          className="mono w-full border border-[var(--ink-primary)] px-4 py-3 text-[12px] tracking-[0.05em] uppercase hover:bg-[var(--bg-vellum-subtle)]"
        >
          Continue with Google
        </button>
      </form>
    </>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="vellum-scroll-wrap items-center">
      <article className="vellum-sheet max-w-[420px]">
        <header className="sheet-header">
          <h1 className="sheet-title">Admin</h1>
          <span className="sheet-date mono">Owner only</span>
        </header>
        <p className="sheet-intro">The public site needs no sign in. This is for the site owner.</p>
        <Suspense fallback={null}>
          <LoginBody {...props} />
        </Suspense>
      </article>
    </div>
  );
}
