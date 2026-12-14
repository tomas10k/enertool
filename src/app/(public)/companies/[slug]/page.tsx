import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { PageShell } from "@/components/shell/PageShell";
import { formatValuationM } from "@/lib/companies/table";
import { formatDate, formatUsd, hostOf } from "@/lib/format";
import { getCompany } from "@/lib/public/queries";
import { inkClass } from "@/lib/sector";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-[var(--border-hairline)] py-2">
      <dt className="mono text-[10px] tracking-[0.05em] text-[var(--ink-muted)] uppercase">{label}</dt>
      <dd className="mt-0.5 text-[15px]">{children}</dd>
    </div>
  );
}

async function Company({ params }: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const c = await getCompany(slug);
  if (!c) notFound();
  const host = hostOf(c.website);

  return (
    <article className="flex flex-col gap-7">
      <div className="flex flex-wrap items-center gap-5">
        <CompanyLogo company={c} name={c.name} size={72} />
        <div>
          <h2 className="text-[30px] leading-tight font-normal tracking-tight">{c.name}</h2>
          <p className="mono mt-1 text-[11px] tracking-[0.06em] uppercase">
            <span className={inkClass(c.category)}>{c.category}</span>
            {host && c.website && (
              <>
                <span className="text-[var(--ink-muted)]"> · </span>
                <a href={c.website} target="_blank" rel="noopener noreferrer" className="text-[var(--ink-muted)] underline underline-offset-2">{host}</a>
              </>
            )}
          </p>
        </div>
      </div>

      <dl className="grid gap-x-6 sm:grid-cols-3">
        {c.hq_location && <Fact label="Headquarters">{c.hq_location}</Fact>}
        {c.pitchbook_industry && <Fact label="Type">{c.pitchbook_industry}</Fact>}
        {c.valuation_usd_m !== null && (
          <Fact label="Last known valuation">
            {formatValuationM(c.valuation_usd_m)}
            <span className="mono ml-1 text-[10px] text-[var(--ink-muted)]">
              {c.valuation_source}{c.valuation_as_of ? ` · ${formatDate(c.valuation_as_of, "short")}` : ""}
            </span>
          </Fact>
        )}
        {(c.last_round_type || c.last_round_date) && (
          <Fact label="Last round">
            {[c.last_round_type, c.last_round_amount_usd ? formatUsd(Number(c.last_round_amount_usd)) : null].filter(Boolean).join(" · ")}
            {c.last_round_date && <span className="mono ml-1 text-[10px] text-[var(--ink-muted)]">{formatDate(c.last_round_date, "short")}</span>}
          </Fact>
        )}
        {c.total_raised_usd !== null && <Fact label="Total raised">{formatUsd(Number(c.total_raised_usd))}</Fact>}
      </dl>

      {c.what_they_do && (
        <section>
          <h3 className="digest-meta mono">What they do</h3>
          <p className="digest-summary">{c.what_they_do}</p>
        </section>
      )}
      {c.how_it_works && (
        <section>
          <h3 className="digest-meta mono">How it works</h3>
          <p className="digest-summary">{c.how_it_works}</p>
        </section>
      )}
      {!c.what_they_do && <p className="sheet-empty">Description coming soon.</p>}
      <Link href="/companies" className="sheet-date mono self-start">All companies</Link>
    </article>
  );
}

export default function CompanyPage(props: PageProps<"/companies/[slug]">) {
  return (
    <PageShell title="Company">
      <Company {...props} />
    </PageShell>
  );
}
