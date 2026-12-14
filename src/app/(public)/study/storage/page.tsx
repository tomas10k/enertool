import "../study.css";
import "../learn.css";
import { DuckCurve } from "@/components/public/learn/DuckCurve";
import { DurationLadder } from "@/components/public/learn/DurationLadder";
import { HoursCalc } from "@/components/public/learn/HoursCalc";
import { LearnTabs } from "@/components/public/learn/LearnTabs";
import { QuizMe, Section } from "@/components/public/learn/Section";
import { StorageCompare } from "@/components/public/learn/StorageCompare";
import { TechCards } from "@/components/public/learn/TechCards";
import { PageShell } from "@/components/shell/PageShell";
import { getStudyItems } from "@/lib/public/study";
import { SRC } from "@/lib/study/learn/sources";

export const metadata = { title: "Storage · Study · Enertool" };

/** Memory hooks come from the approved concept cards, so the card and the quiz say the same thing. */
async function Techs() {
  const items = await getStudyItems();
  const hooks: Record<string, string | null> = {};
  for (const i of items) if (i.type === "concept" && i.topic === "storage" && i.slug) hooks[i.slug] = i.memory_hook;
  return <TechCards hooks={hooks} />;
}

/** Storage: why we need it, the units, the ladder of hours, how each technology works, and the incumbents. */
export default function StorageLearnPage() {
  return (
    <PageShell title="Study" meta="Learn: storage" wide>
      <LearnTabs />
      <nav className="lj mono" aria-label="On this page">
        <a href="#why">Why</a> <a href="#units">Units</a> <a href="#ladder">Ladder</a> <a href="#techs">How each works</a> <a href="#compare">Incumbents</a>
      </nav>

      <Section id="why" kicker="1 · Why" title="Solar empties the middle of the day and leaves a steep evening ramp." sources={[SRC.caisoDuck, SRC.betDeck]}>
        <DuckCurve />
      </Section>

      <Section id="units" kicker="2 · The units" title="MW is how wide the pipe is. MWh is how big the tank is. Hours = MWh ÷ MW.">
        <HoursCalc />
      </Section>

      <Section id="ladder" kicker="3 · The ladder" title="Each technology owns a range of hours. Pick a job and see what fits." quiz="storage" sources={[SRC.betDeck, SRC.pnnl, SRC.liftoff]}>
        <DurationLadder />
      </Section>

      <Section id="techs" kicker="4 · How each one works" title="Every storage technology does three things: charge, store, discharge. Flip the switch to watch each one." quiz="storage">
        <Techs />
      </Section>

      <Section id="compare" kicker="5 · The incumbents" title="Lithium ion covers hours, long duration storage covers days, gas peakers cover anything, at a price." sources={[SRC.betDeck, SRC.lazard, SRC.mit]}>
        <StorageCompare />
      </Section>

      <div className="ls-end">
        <QuizMe topic="storage" label="Quiz me on storage" />
      </div>
    </PageShell>
  );
}
