import { publicEnv } from "@/config/env.public";
import { PUBLISHER_WORDMARKS } from "@/config/publisherWordmarks";
import { hostOf } from "@/lib/format";
import { publicAssetUrl } from "@/lib/storage";

// Logo source for a company: an uploaded logo (public-assets) always wins;
// otherwise Brandfetch's Logo API by website domain. Brandfetch terms require
// hotlinking: render with a plain <img>, never next/image or any proxy/re-host.

export type LogoVariant = "icon" | "logo";

export interface LogoSubject {
  website: string | null;
  logo_path: string | null;
}

export function logoSrc(company: LogoSubject, variant: LogoVariant = "icon", px = 128): string | null {
  const uploaded = publicAssetUrl(company.logo_path);
  if (uploaded) return uploaded;

  const clientId = publicEnv.NEXT_PUBLIC_BRANDFETCH_CLIENT_ID;
  const domain = hostOf(company.website);
  if (!clientId || !domain) return null;

  // theme/dark = the dark version of the logo, for the light vellum sheet.
  const size = variant === "icon" ? `w/${px}/h/${px}` : `w/${px * 4}`;
  return `https://cdn.brandfetch.io/domain/${encodeURIComponent(domain)}/${size}/theme/dark/fallback/lettermark/${variant}?c=${encodeURIComponent(clientId)}`;
}

/**
 * Domains where Brandfetch returns the wrong brand (utilitydive.com shows its parent,
 * Industry Dive). These use our stored wordmark when there is one, else the name.
 */
const NOT_BRANDFETCH = new Set(["utilitydive.com"]);

/**
 * A publisher's horizontal wordmark (Brandfetch `logo` type, dark version for the light
 * sheet) as PNG. No fallback image: a missing logo 404s and the page shows the name.
 */
export function publisherLogoSrc(domain: string | null, heightPx = 44): string | null {
  const clientId = publicEnv.NEXT_PUBLIC_BRANDFETCH_CLIENT_ID;
  if (!domain) return null;
  if (NOT_BRANDFETCH.has(domain)) return PUBLISHER_WORDMARKS[domain]?.url ?? null;
  if (!clientId) return null;
  return `https://cdn.brandfetch.io/domain/${encodeURIComponent(domain)}/h/${heightPx}/theme/dark/fallback/404/logo.png?c=${encodeURIComponent(clientId)}`;
}
