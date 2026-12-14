import { EnergyDealsLedger, RoundsLedger } from "@/components/public/DealsTable";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { getDeals } from "@/lib/public/queries";

export const metadata = { title: "Deals · Enertool" };

const h2 = "sec-title mt-12 border-t pt-4 text-[30px] leading-tight font-normal tracking-[-0.02em] first:mt-0";
const h3 = "mono mt-6 mb-1 text-[11px] tracking-[0.06em] uppercase text-[var(--ink-muted)]";

async function Deals() {
  const deals = await getDeals(300);
  const rounds = deals.filter((d) => d.kind === "funding");
  const energyRounds = rounds.filter((d) => d.sector !== "tech");
  const techRounds = rounds.filter((d) => d.sector === "tech");
  const energyDeals = deals.filter((d) => d.kind === "energy");
  if (!deals.length) return <EmptyState>No deals tracked yet.</EmptyState>;

  return (
    <>
      <section className="sec-energy">
        <h2 className={h2}>Growth rounds</h2>
        <p className="source-note">Companies raising $100M or more: who is scaling in energy and tech.</p>
        {!rounds.length && <EmptyState>No rounds yet.</EmptyState>}
        {!!energyRounds.length && (
          <>
            <h3 className={h3}>Energy</h3>
            <RoundsLedger deals={energyRounds} />
          </>
        )}
        {!!techRounds.length && (
          <div className="sec-tech">
            <h3 className={h3}>Tech</h3>
            <RoundsLedger deals={techRounds} />
          </div>
        )}
      </section>
      <section className="sec-macro">
        <h2 className={h2}>Energy deals</h2>
        <p className="source-note">Hyperscalers and infrastructure developers securing power: PPAs, offtakes and stakes.</p>
        {energyDeals.length ? <EnergyDealsLedger deals={energyDeals} /> : <EmptyState>No energy deals yet.</EmptyState>}
      </section>
    </>
  );
}

export default function DealsPage() {
  return (
    <PageShell title="Deals" meta="From the daily news">
      <Deals />
    </PageShell>
  );
}
