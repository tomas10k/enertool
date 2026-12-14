import "../study.css";
import "../learn.css";
import { CompanySwarm, type SwarmCompany } from "@/components/public/learn/CompanySwarm";
import { LearnTabs } from "@/components/public/learn/LearnTabs";
import { Section } from "@/components/public/learn/Section";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { getApprovedCompanies } from "@/lib/public/queries";

export const metadata = { title: "Players · Study · Enertool" };

async function Swarm() {
  const rows = await getApprovedCompanies();
  const companies: SwarmCompany[] = rows
    .filter((c) => c.valuation_usd_m != null)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      website: c.website,
      logo_path: c.logo_path,
      category: c.category,
      what_they_do: c.what_they_do,
      valuationM: Number(c.valuation_usd_m),
      valuation_as_of: c.valuation_as_of,
    }));
  if (!companies.length) return <EmptyState>No companies yet.</EmptyState>;
  return <CompanySwarm companies={companies} />;
}

/** The growth stage players in each space, by valuation: learn the logos and who leads. */
export default function PlayersLearnPage() {
  return (
    <PageShell title="Study" meta="Learn: the players" wide>
      <LearnTabs />
      <Section id="swarm" kicker="The map" title="The leaders in each space. Further right and bigger means a higher valuation.">
        <p className="ls-text">Tap a logo to see what they do. The big utilities and power producers are on the Grid page.</p>
        <Swarm />
      </Section>
    </PageShell>
  );
}
