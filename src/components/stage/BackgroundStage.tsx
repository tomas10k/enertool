"use client";

import { usePathname } from "next/navigation";
import type { BackgroundTab } from "@/lib/public/settings";

/** Which tab's photograph a route shows. Admin, login and study use Home's. */
export function tabForPath(pathname: string): BackgroundTab {
  if (pathname.startsWith("/news")) return "news";
  if (pathname.startsWith("/companies")) return "companies";
  if (pathname.startsWith("/deals")) return "deals";
  if (pathname.startsWith("/sources")) return "sources";
  return "home";
}

/**
 * Fixed photographic stage behind every page. Lives in the root layout so it
 * persists across navigation and plates crossfade (CSS opacity transition).
 */
export function BackgroundStage({ urls }: { urls: Partial<Record<BackgroundTab, string | null>> }) {
  const active = tabForPath(usePathname());
  return (
    <div className="bg-stage" aria-hidden="true">
      {Object.entries(urls).map(([tab, url]) =>
        url ? (
          // Plain img: full bleed cover art; Supabase serves it from its CDN.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={tab}
            src={url}
            alt=""
            className={`bg-plate${tab === active ? " is-active" : ""}`}
            fetchPriority={tab === active ? "high" : "low"}
            decoding="async"
          />
        ) : null,
      )}
      <div className="bg-scrim" />
      <div className="bg-grain" />
    </div>
  );
}
