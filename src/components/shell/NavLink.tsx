"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface NavLinkProps {
  href: string;
  label: string;
  /** Match only the exact path. */
  exact?: boolean;
}

/** Static fallback used while the active state streams in. */
export function PlainNavLink({ href, label }: NavLinkProps) {
  return (
    <Link href={href} className="nav-btn">
      {label}
    </Link>
  );
}

export function ActiveNavLink({ href, label, exact }: NavLinkProps) {
  const pathname = usePathname();
  const active = pathname === href || (!exact && pathname.startsWith(`${href}/`));
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={cn("nav-btn", active && "is-active")}>
      {label}
    </Link>
  );
}
