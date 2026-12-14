import Link from "next/link";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { inkClass } from "@/lib/sector";
import { reviewProposal } from "./actions";

export const metadata = { title: "Proposals · Admin · Enertool" };

interface ProposalRow {
  id: string;
  name: string;
  website: string | null;
  logo_path: string | null;
  category: string;
  what_they_do: string | null;
  how_it_works: string | null;
  identity_flag: string | null;
  proposal_reason: string | null;
  created_at: string;
  items: { title: string; canonical_url: string | null } | null;
}

function Decision({ id, decision, label }: { id: string; decision: "approved" | "rejected"; label: string }) {
  return (
    <form action={reviewProposal}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <Button type="submit" size="sm" variant={decision === "approved" ? "default" : "outline"}>
        {label}
      </Button>
    </form>
  );
}

async function Proposals() {
  await verifyOwner();
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("companies")
    .select("id, name, website, logo_path, category, what_they_do, how_it_works, identity_flag, proposal_reason, created_at, items:source_item_id(title, canonical_url)")
    .eq("status", "proposed")
    .order("created_at", { ascending: false });
  if (error) return <p className="text-sm text-destructive">Could not load proposals: {error.message}</p>;
  const rows = (data ?? []) as unknown as ProposalRow[];
  if (!rows.length) return <p className="sheet-empty">Nothing to review. New companies from growth rounds and energy deals land here.</p>;

  return (
    <div>
      {rows.map((c) => (
        <article key={c.id} className="digest-item">
          <div className="flex items-start gap-4">
            <CompanyLogo company={c} name={c.name} size={48} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="company-name">
                  {c.name} <span className={`mono ml-1 text-[11px] uppercase ${inkClass(c.category)}`}>{c.category}</span>
                </h2>
                {c.website && (
                  <a href={c.website} target="_blank" rel="noopener noreferrer" className="mono text-[11px] text-[var(--ink-muted)] hover:underline">
                    {c.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                  </a>
                )}
              </div>
              <p className="mono mt-1 text-[11px] uppercase text-[var(--ink-muted)]">
                Why: {c.proposal_reason ?? "from the news"}
                {c.items?.canonical_url && (
                  <>
                    {" · "}
                    <a href={c.items.canonical_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      source story
                    </a>
                  </>
                )}
              </p>
              {c.identity_flag && <p className="mt-2 text-[13px] text-[var(--accent-grid)]">Check identity: {c.identity_flag}</p>}
              <p className="digest-summary mt-3">{c.what_they_do}</p>
              <p className="digest-summary mt-2 text-[15px]">{c.how_it_works}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Decision id={c.id} decision="approved" label="Approve" />
                <Link href={`/admin/companies/${c.id}`} className="mono inline-flex items-center border border-[var(--border-hairline)] px-3 text-[11px] uppercase hover:bg-[var(--bg-vellum-subtle)]">
                  Edit
                </Link>
                <Decision id={c.id} decision="rejected" label="Reject" />
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function ProposalsPage() {
  return (
    <PageShell title="Proposals" meta={<Link href="/admin">Admin</Link>}>
      <Proposals />
    </PageShell>
  );
}
