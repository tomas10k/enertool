import Link from "next/link";
import { Suspense } from "react";
import { ActiveNavLink, PlainNavLink } from "./NavLink";
import { HeaderAccount, OwnerTabs } from "./OwnerLinks";

const LINKS = [
  { href: "/news", label: "News" },
  { href: "/companies", label: "Companies" },
  { href: "/deals", label: "Deals" },
  { href: "/sources", label: "Sources" },
  { href: "/study", label: "Study" },
] as const;

/** Enertool aperture and grid horizon mark, from the mockup. */
function BrandMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" stroke="currentColor" strokeWidth="1.25" />
      <path d="M7.5 16C7.5 11.3056 11.3056 7.5 16 7.5C20.6944 7.5 24.5 11.3056 24.5 16" stroke="currentColor" strokeWidth="1.25" />
      <line x1="2.5" y1="16" x2="29.5" y2="16" stroke="currentColor" strokeWidth="1.25" />
      <line x1="6" y1="20.5" x2="26" y2="20.5" stroke="currentColor" strokeWidth="1" strokeOpacity="0.75" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-left">
        <Link href="/" className="brand-link" aria-label="Enertool home">
          <BrandMark />
          <span>Enertool</span>
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((l) => (
            <Suspense key={l.href} fallback={<PlainNavLink {...l} />}>
              <ActiveNavLink {...l} />
            </Suspense>
          ))}
          <Suspense fallback={null}>
            <OwnerTabs />
          </Suspense>
        </nav>
      </div>
      <div className="header-right">
        <Suspense fallback={null}>
          <HeaderAccount />
        </Suspense>
      </div>
    </header>
  );
}
