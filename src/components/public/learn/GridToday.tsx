import { TODAY_LANES, VALVE, type LearnFact } from "@/lib/study/learn/gridPlayers";
import { cn } from "@/lib/utils";

/** Slide 24: four gatekeepers between a data center and its power. */
export function Valve() {
  return (
    <div className="vv">
      <div className="vv-stats">
        {VALVE.stats.map((s) => (
          <span key={s.big} className="vv-stat">
            <b>{s.big}</b>
            {s.small}
          </span>
        ))}
      </div>
      <ol className="vv-gates">
        {VALVE.gates.map((g, i) => (
          <li key={g.who} className={cn("vv-gate", "newest" in g && g.newest && "is-newest")}>
            <span className="vv-num">{i + 1}</span>
            <span className="vv-text">
              <b>{g.who}</b>
              {g.does}
            </span>
            <span className="vv-eg">{g.eg}</span>
          </li>
        ))}
      </ol>
      <p className="vv-demand">{VALVE.demand}</p>
    </div>
  );
}

const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });

function FactSource({ f }: { f: LearnFact }) {
  if (!f.source_label) return null;
  return f.source_url ? (
    <a className="tl-src" href={f.source_url} target="_blank" rel="noopener noreferrer">
      {f.source_label}
    </a>
  ) : (
    <span className="tl-src">{f.source_label}</span>
  );
}

/** Slide 26: since 2025, three ways the rules moved, then the law. Facts come from learn_facts. */
export function TodayLanes({ facts }: { facts: LearnFact[] }) {
  const checked = facts.map((f) => f.checked_at).filter((d): d is string => !!d).sort().at(-1);
  const law = facts.filter((f) => f.lane === "law");
  return (
    <div className="tl">
      {TODAY_LANES.map((lane) => (
        <div key={lane.key} className={cn("tl-lane", `tone-${lane.tone}`)}>
          <header>
            <b>{lane.title}</b>
            <span>{lane.sub}</span>
          </header>
          <ol>
            {facts
              .filter((f) => f.lane === lane.key)
              .map((f) => (
                <li key={f.id}>
                  <span className="tl-when mono">{f.when_label}</span>
                  <span>
                    <b>{f.who}:</b> {f.what} <FactSource f={f} />
                  </span>
                </li>
              ))}
          </ol>
        </div>
      ))}
      {law.length > 0 && (
        <ul className="tl-baaja">
          {law.map((f) => (
            <li key={f.id}>
              <b>{f.who}, {f.when_label}:</b> {f.what}. <FactSource f={f} />
            </li>
          ))}
        </ul>
      )}
      <p className="tl-checked mono">{checked ? `Checked against the news on ${SHORT.format(new Date(checked))}` : "Facts as of the Grid 101 deck, Nov 2026"}</p>
    </div>
  );
}
