import Link from "next/link";
import { CompanyGrid } from "@/components/public/CompanyGrid";
import { CompanyTable } from "@/components/public/CompanyTable";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { getApprovedCompanies } from "@/lib/public/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "Companies · Enertool" };

async function Companies({ searchParams }: PageProps<"/companies">) {
  const { view } = await searchParams;
  const asTable = view === "table";
  const companies = await getApprovedCompanies();
  if (!companies.length) return <EmptyState>Company profiles are coming soon.</EmptyState>;

  return (
    <>
      <nav className="chip-row mono" aria-label="View">
        <Link href="/companies" className={cn("chip", !asTable && "is-active")}>Cards</Link>
        <Link href="/companies?view=table" className={cn("chip", asTable && "is-active")}>Table</Link>
      </nav>
      {asTable ? <CompanyTable companies={companies} /> : <CompanyGrid companies={companies} />}
    </>
  );
}

export default function CompaniesPage(props: PageProps<"/companies">) {
  return (
    <PageShell title="Companies" meta="Cleantech and AI infrastructure" wide>
      <Companies {...props} />
    </PageShell>
  );
}
