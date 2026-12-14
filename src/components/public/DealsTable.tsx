import Link from "next/link";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { PublisherMark } from "@/components/public/PublisherMark";
import { publisherOf } from "@/lib/digest/publisher";
import { formatDate, formatUsd } from "@/lib/format";
import { publisherLogoSrc } from "@/lib/logo";
import type { PublicDeal } from "@/lib/public/queries";

// The Deals tab: growth rounds ($100M+, energy then tech) and energy deals
// (hyperscalers and infrastructure developers securing power).

function Source({ d }: { d: PublicDeal }) {
  if (!d.source_url) return null;
  const pub = publisherOf(d.source_url, d.source_name ?? "Source");
  return <PublisherMark src={publisherLogoSrc(pub.domain)} name={pub.name} href={/^https?:\/\//.test(d.source_url) ? d.source_url : null} />;
}

/** Company name: links to its card when tracked, otherwise to the story. */
function Name({ d, name }: { d: PublicDeal; name: string }) {
  if (d.company_ref) {
    return (
      <Link href={`/companies/${d.company_ref.slug}`} className="hover:underline hover:underline-offset-4">
        {name}
      </Link>
    );
  }
  return d.source_url ? (
    <a href={d.source_url} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline hover:underline-offset-4">
      {name}
    </a>
  ) : (
    <>{name}</>
  );
}

function Readout({ d, value }: { d: PublicDeal; value: string }) {
  return (
    <div className="metric-readout mono flex flex-col items-end gap-1">
      <span>
        {value}
        <span className="metric-sub">{formatDate(d.announced_on, "short")}</span>
      </span>
      <Source d={d} />
    </div>
  );
}

export function RoundsLedger({ deals }: { deals: PublicDeal[] }) {
  return (
    <div>
      {deals.map((d) => (
        <div key={d.id} className="ledger-row">
          <CompanyLogo company={d.company_ref ?? { website: null, logo_path: null }} name={d.company} size={40} />
          <div>
            <div className="company-name">
              <Name d={d} name={d.company} />
            </div>
            <p className="company-thesis">
              {[d.company_ref?.category, d.investors.length ? `Investors: ${d.investors.slice(0, 3).join(", ")}` : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="vertical-label mono">{d.round ?? ""}</div>
          <Readout d={d} value={formatUsd(d.amount_usd)} />
        </div>
      ))}
    </div>
  );
}

export function EnergyDealsLedger({ deals }: { deals: PublicDeal[] }) {
  return (
    <div>
      {deals.map((d) => {
        const size = [d.mw ? `${d.mw >= 1000 ? `${Number((d.mw / 1000).toFixed(1))} GW` : `${d.mw} MW`}` : null, d.amount_usd ? formatUsd(d.amount_usd) : null].filter(Boolean).join(" · ");
        return (
          <div key={d.id} className="ledger-row">
            <CompanyLogo company={d.company_ref ?? { website: null, logo_path: null }} name={d.company} size={40} />
            <div>
              <div className="company-name">
                {d.buyer} <span className="text-[var(--ink-muted)]">→</span> <Name d={d} name={d.company} />
              </div>
              <p className="company-thesis">{[d.technology, d.term_years ? `${d.term_years} years` : null].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="vertical-label mono">{d.deal_type ?? ""}</div>
            <Readout d={d} value={size || "Undisclosed"} />
          </div>
        );
      })}
    </div>
  );
}
