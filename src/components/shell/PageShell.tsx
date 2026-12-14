import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Inner page frame: the 720px vellum sheet floating over the tab's background.
 * Anything that reads runtime data (session, params) goes in `children`, which
 * streams inside Suspense (required by Cache Components).
 */
export function PageShell({
  title,
  meta,
  intro,
  wide,
  children,
}: {
  title: string;
  meta?: ReactNode;
  intro?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="vellum-scroll-wrap">
      <article className={cn("vellum-sheet", wide && "is-wide")}>
        <header className="sheet-header">
          <h1 className="sheet-title">{title}</h1>
          {meta && <span className="sheet-date mono">{meta}</span>}
        </header>
        {intro && <p className="sheet-intro">{intro}</p>}
        <Suspense fallback={<p className="sheet-empty">Loading…</p>}>{children}</Suspense>
      </article>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="sheet-empty">{children}</p>;
}
