"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { usState } from "@/lib/companies/importClean";
import {
  EMPTY_FILTERS, filterCompanies, formatValuationM, optionsFor, sortCompanies, VALUATION_BANDS,
  type SortKey, type TableCompany, type TableFilters,
} from "@/lib/companies/table";
import { formatDate, formatUsd } from "@/lib/format";
import { inkClass } from "@/lib/sector";
import { cn } from "@/lib/utils";

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: "name", label: "Company" },
  { key: "category", label: "Category" },
  { key: "pitchbook_industry", label: "Type", className: "hidden md:table-cell" },
  { key: "hq_location", label: "HQ" },
  { key: "valuation_usd_m", label: "Valuation", className: "text-right" },
  { key: "last_round_date", label: "Last round" },
  { key: "last_round_amount_usd", label: "Amount", className: "text-right" },
];

const selectClass = "mono border border-[var(--border-hairline)] bg-transparent px-2 py-1 text-[11px]";

/** Table view: every column sortable, filters on top; all rows live in the browser. */
export function CompanyTable({ companies }: { companies: TableCompany[] }) {
  const [filters, setFilters] = useState<TableFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "valuation_usd_m", dir: "desc" });

  const options = useMemo(
    () => ({
      country: optionsFor(companies, (c) => c.country),
      state: optionsFor(companies, (c) => usState(c.hq_location)),
      category: optionsFor(companies, (c) => c.category),
      industry: optionsFor(companies, (c) => c.pitchbook_industry),
    }),
    [companies],
  );
  const rows = useMemo(() => sortCompanies(filterCompanies(companies, filters), sort.key, sort.dir), [companies, filters, sort]);
  const set = (patch: Partial<TableFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }));

  const select = (label: string, value: string, list: readonly string[], onChange: (v: string) => void) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
      <option value="">{label}</option>
      {list.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Search companies"
          className="mono w-full border border-[var(--border-hairline)] bg-transparent px-2 py-1 text-[12px] sm:w-48"
        />
        {select("Country", filters.country, options.country, (v) => set({ country: v }))}
        {select("US state", filters.state, options.state, (v) => set({ state: v }))}
        {select("Category", filters.category, options.category, (v) => set({ category: v }))}
        {select("Type", filters.industry, options.industry, (v) => set({ industry: v }))}
        {select("Valuation", filters.band, VALUATION_BANDS, (v) => set({ band: v }))}
        <label className="mono flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
          <input type="checkbox" checked={filters.hasRound} onChange={(e) => set({ hasRound: e.target.checked })} /> Known last round
        </label>
        <span className="mono ml-auto text-[11px] text-[var(--ink-muted)]">
          {rows.length} of {companies.length}
          {JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS) && (
            <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="ml-2 underline underline-offset-2">
              Clear
            </button>
          )}
        </span>
      </div>

      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-[var(--ink-primary)]">
              {COLUMNS.map((c) => (
                <th key={c.key} className={cn("mono px-2 py-2 text-left text-[10px] font-normal tracking-[0.05em] uppercase", c.className)}>
                  <button type="button" onClick={() => toggleSort(c.key)} className="hover:underline">
                    {c.label}
                    {sort.key === c.key ? (sort.dir === "asc" ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.slug} className="border-b border-[var(--border-hairline)] hover:bg-[var(--bg-vellum-subtle)]">
                <td className="sticky left-0 bg-[var(--bg-vellum)] px-2 py-2">
                  <Link href={`/companies/${c.slug}`} className="flex items-center gap-2 hover:underline hover:underline-offset-4">
                    <CompanyLogo company={c} name={c.name} size={28} />
                    <span className="whitespace-nowrap">{c.name}</span>
                  </Link>
                </td>
                <td className={cn("mono px-2 py-2 text-[10px] uppercase", inkClass(c.category))}>{c.category}</td>
                <td className="hidden px-2 py-2 text-[13px] text-[var(--ink-secondary)] md:table-cell">{c.pitchbook_industry}</td>
                <td className="px-2 py-2 text-[13px] whitespace-nowrap text-[var(--ink-secondary)]">{c.hq_location ?? c.country}</td>
                <td className="mono px-2 py-2 text-right text-[12px]">{formatValuationM(c.valuation_usd_m)}</td>
                <td className="mono px-2 py-2 text-[11px] whitespace-nowrap">
                  {c.last_round_type ?? ""}
                  {c.last_round_date && <span className="block text-[var(--ink-muted)]">{formatDate(c.last_round_date, "short")}</span>}
                </td>
                <td className="mono px-2 py-2 text-right text-[12px]">{c.last_round_amount_usd ? formatUsd(Number(c.last_round_amount_usd)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="sheet-empty">No companies match these filters.</p>}
      </div>
    </div>
  );
}
