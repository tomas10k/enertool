"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LEARN_TABS } from "@/lib/study/learn/links";
import { cn } from "@/lib/utils";

/** Practice first, then the three Learn pages. Always visible at the top of Study. */
export function LearnTabs() {
  const pathname = usePathname();
  return (
    <nav className="lt" aria-label="Study">
      {LEARN_TABS.map((t, i) => (
        <span key={t.href} className="lt-item">
          {i === 1 && <span className="lt-label mono">Learn</span>}
          <Link href={t.href} aria-current={pathname === t.href ? "page" : undefined} className={cn("lt-tab", i === 0 && "is-practice", pathname === t.href && "is-active")}>
            {t.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}
