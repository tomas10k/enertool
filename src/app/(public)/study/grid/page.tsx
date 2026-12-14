import "../study.css";
import "../learn.css";
import { ChainBar, OwnerLegend } from "@/components/public/learn/ChainBar";
import { CheckIn } from "@/components/public/learn/CheckIn";
import { TodayLanes, Valve } from "@/components/public/learn/GridToday";
import { HistoryStepper } from "@/components/public/learn/HistoryStepper";
import { LearnTabs } from "@/components/public/learn/LearnTabs";
import { ModelExplorer } from "@/components/public/learn/ModelExplorer";
import { OwnersGrid } from "@/components/public/learn/OwnersGrid";
import { RoadAnalogy } from "@/components/public/learn/RoadAnalogy";
import { QuizMe, Section } from "@/components/public/learn/Section";
import { PageShell } from "@/components/shell/PageShell";
import { getLearnFacts } from "@/lib/public/study";
import { BRIGHT_LINE } from "@/lib/study/learn/grid";
import { SRC } from "@/lib/study/learn/sources";

export const metadata = { title: "Grid · Study · Enertool" };

async function Today() {
  return <TodayLanes facts={await getLearnFacts()} />;
}

/** How the US grid works, in the order Grid 101 tells it: the chain, its history, four models, the players, today. */
export default function GridLearnPage() {
  return (
    <PageShell title="Study" meta="Learn: the grid" wide>
      <LearnTabs />
      <nav className="lj mono" aria-label="On this page">
        <a href="#chain">Chain</a> <a href="#history">History</a> <a href="#models">Four models</a> <a href="#four-answers">Check in</a>{" "}
        <a href="#owners">Owners</a> <a href="#valve">Bottlenecks</a> <a href="#today">Today</a>
      </nav>

      <Section id="chain" kicker="1 · The chain" title="Power moves through five links. Washington regulates two; states regulate three." sources={[SRC.fpa]}>
        <ChainBar chain={BRIGHT_LINE} />
        <OwnerLegend owners={["utility"]} />
      </Section>

      <Section id="history" kicker="2 · How we got here" title="Six steps from local monopolies to two models." quiz="grid_history">
        <OwnerLegend owners={["utility", "independent", "rto", "none"]} />
        <HistoryStepper />
        <h3 className="ls-sub">Opening the wires, as a road</h3>
        <RoadAnalogy />
      </Section>

      <Section id="models" kicker="3 · Four models" title="Two questions sort every region: does an RTO run the grid, and did the state break up its utility?" quiz="grid_models" sources={[SRC.gridDeck]}>
        <ModelExplorer />
      </Section>

      <Section id="four-answers" kicker="4 · Check in" title="A hyperscaler wants 500 MW by 2029. Guess each cell, then tap it." quiz="grid_scenarios" sources={[SRC.gridDeck]}>
        <p className="ls-text">Hint: in each column, ask who owns the plants and who owns the wires.</p>
        <CheckIn />
      </Section>

      <Section id="owners" kicker="5 · The owners" title="Utilities own whole chains locally; producers own plants across markets." quiz="grid_players" sources={[SRC.gridDeck]}>
        <OwnersGrid />
      </Section>

      <Section id="valve" kicker="6 · The bottleneck" title="Flat demand for 15 years, then a surge. Four gatekeepers hold the valve.">
        <Valve />
      </Section>

      <Section id="today" kicker="7 · Today" title="Since 2025, new rules push data centers to pay their own way." quiz="grid_today">
        <Today />
      </Section>

      <div className="ls-end">
        <QuizMe topic="grid" label="Quiz me on the whole grid" />
      </div>
    </PageShell>
  );
}
