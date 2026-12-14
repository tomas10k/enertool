import Link from "next/link";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { COMPANY_STATUSES } from "@/lib/admin/companySchema";
import { verifyOwner } from "@/lib/auth/dal";
import { inkClass } from "@/lib/sector";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { setCompanyStatus } from "./actions";

const STATUS_INK: Record<string, string> = { approved: "ink-cleantech", proposed: "ink-grid", rejected: "text-[var(--ink-muted)]" };

async function CompanyAdminList({ searchParams }: PageProps<"/admin/companies">) {
  await verifyOwner();
  const { status } = await searchParams;
  const filter = COMPANY_STATUSES.find((s) => s === status) ?? null;
  const review = status === "unsure" || status === "nodescription" ? status : null;

  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("companies")
    .select("id, name, website, logo_path, category, status, identity_flag, description_status")
    .order("updated_at", { ascending: false });
  if (filter) query = query.eq("status", filter);
  if (review === "unsure") query = query.not("identity_flag", "is", null);
  if (review === "nodescription") query = query.eq("description_status", "missing");
  const { data: companies, error } = await query;
  if (error) return <p className="text-sm text-destructive">Could not load companies: {error.message}</p>;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <nav className="chip-row mono mb-0">
          {[null, ...COMPANY_STATUSES].map((s) => (
            <Link key={s ?? "all"} href={s ? `/admin/companies?status=${s}` : "/admin/companies"} className={cn("chip", filter === s && "is-active")}>
              {s ?? "all"}
            </Link>
          ))}
          <Link href="/admin/companies?status=unsure" className={cn("chip", review === "unsure" && "is-active")}>unsure identity</Link>
          <Link href="/admin/companies?status=nodescription" className={cn("chip", review === "nodescription" && "is-active")}>no description</Link>
        </nav>
        <Link href="/admin/companies/new" className="mono ml-auto border border-[var(--ink-primary)] px-3 py-1 text-[11px] uppercase hover:bg-[var(--bg-vellum-subtle)]">
          Add company
        </Link>
      </div>

      {!companies?.length ? (
        <EmptyState>No companies{filter ? ` with status ${filter}` : ""} yet.</EmptyState>
      ) : (
        companies.map((c) => (
          <div key={c.id} className="ledger-row">
            <CompanyLogo company={c} name={c.name} size={40} />
            <div>
              <Link href={`/admin/companies/${c.id}`} className="company-name hover:underline hover:underline-offset-4">
                {c.name}
              </Link>
              <div className={cn("vertical-label mono mt-1", inkClass(c.category))}>{c.category}</div>
            </div>
            <span className={cn("vertical-label mono", STATUS_INK[c.status])}>
              {c.status}
              {c.identity_flag && <span className="ink-grid block">unsure</span>}
              {c.description_status === "missing" && <span className="block text-[var(--ink-muted)]">no description</span>}
            </span>
            <div className="flex gap-3">
              {c.status !== "approved" && <StatusButton id={c.id} status="approved" label="Approve" />}
              {c.status !== "rejected" && <StatusButton id={c.id} status="rejected" label="Reject" />}
            </div>
          </div>
        ))
      )}
    </>
  );
}

function StatusButton({ id, status, label }: { id: string; status: string; label: string }) {
  return (
    <form action={setCompanyStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className="mono text-[11px] tracking-[0.04em] uppercase underline-offset-4 hover:underline">
        {label}
      </button>
    </form>
  );
}

export default function AdminCompaniesPage(props: PageProps<"/admin/companies">) {
  return (
    <PageShell title="Companies" meta="Only approved ones are public" wide>
      <CompanyAdminList {...props} />
    </PageShell>
  );
}
