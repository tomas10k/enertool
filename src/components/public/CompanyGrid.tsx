import Link from "next/link";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import type { TableCompany } from "@/lib/companies/table";
import { inkClass } from "@/lib/sector";
import { cn } from "@/lib/utils";

/** Cards view: big logo, name, what they do, category in its sector ink. */
export function CompanyGrid({ companies }: { companies: TableCompany[] }) {
  return (
    <div className="grid gap-px border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-2 lg:grid-cols-3">
      {companies.map((c) => (
        <Link key={c.slug} href={`/companies/${c.slug}`} className="group flex flex-col gap-3 bg-[var(--bg-vellum)] p-5 hover:bg-[var(--bg-vellum-subtle)]">
          <div className="flex items-center gap-3">
            <CompanyLogo company={c} name={c.name} size={48} />
            <div className="min-w-0">
              <div className="company-name truncate text-[18px] group-hover:underline group-hover:underline-offset-4">{c.name}</div>
              <div className={cn("vertical-label mono truncate text-[10px]", inkClass(c.category))}>{c.category}</div>
            </div>
          </div>
          <p className="company-thesis line-clamp-4 mt-0">{c.what_they_do ?? "Description coming soon."}</p>
          {(c.hq_location || c.country) && (
            <p className="mono mt-auto text-[10px] tracking-[0.04em] text-[var(--ink-muted)] uppercase">{c.hq_location ?? c.country}</p>
          )}
        </Link>
      ))}
    </div>
  );
}
