"use client";

import Link from "next/link";
import { useState } from "react";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { FAMILY_LABEL, TECHS, type StorageTech } from "@/lib/study/learn/storage";
import { HOW, type Maker } from "@/lib/study/learn/storageTechs";
import { cn } from "@/lib/utils";
import { Sources } from "./Sources";
import { TechDiagram, type Mode } from "./TechDiagram";

/** All nine technologies, each with a diagram that charges and discharges, the facts, and who builds it. */
export function TechCards({ hooks }: { hooks: Record<string, string | null> }) {
  const [mode, setMode] = useState<Mode>("charge");
  return (
    <div className="tcs">
      <div className="tcs-mode" role="group" aria-label="Show every diagram">
        {(["charge", "discharge"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={cn("dl-job", mode === m && "is-on")} onClick={() => setMode(m)}>
            {m === "charge" ? "Charging" : "Discharging"}
          </button>
        ))}
      </div>
      <div className="tcs-grid">
        {TECHS.map((t) => (
          <TechCard key={t.slug} tech={t} mode={mode} hook={hooks[t.slug] ?? null} />
        ))}
      </div>
    </div>
  );
}

function TechCard({ tech, mode, hook }: { tech: StorageTech; mode: Mode; hook: string | null }) {
  const how = HOW[tech.slug]!;
  const back = Math.round((tech.rte[0] + tech.rte[1]) / 20);
  return (
    <article id={`tech-${tech.slug}`} className={cn("tc", `fam-${tech.family}`)}>
      <header>
        <span className="tc-family mono">{FAMILY_LABEL[tech.family]}</span>
        <h3>{tech.name}</h3>
        {hook && <p className="tc-hook">{hook}</p>}
      </header>
      <TechDiagram kind={how.diagram} ion={how.ion} mode={mode} />
      <ol className="tc-steps">
        <li className={cn(mode === "charge" && "is-on")}><b>Charge</b> {how.charge}</li>
        <li><b>Store</b> {how.store}</li>
        <li className={cn(mode === "discharge" && "is-on")}><b>Discharge</b> {how.discharge}</li>
      </ol>
      <div className="tc-facts">
        <Fact label="Hours" value={`${tech.hours[0]} to ${tech.hours[1]}`} />
        <Fact label={tech.heatOut ? "Heat back" : "Comes back"} value={`${tech.rte[0]} to ${tech.rte[1]}%`} />
        <Fact label="Readiness" value={`TRL ${tech.trl}${tech.trl === 9 ? ", bankable" : ""}`} />
      </div>
      <div className="tc-units" aria-label={`Put in 10 units, get about ${back} back`}>
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className={i < back ? "is-back" : "is-lost"} />
        ))}
        <span className="mono">10 in, about {back} back</span>
      </div>
      <p className="tc-meta"><b>Best for:</b> {how.bestFor}</p>
      <p className="tc-meta"><b>The catch:</b> {how.catch}</p>
      <p className="tc-meta"><b>Example:</b> {tech.flagship}.</p>
      <Makers makers={how.makers} />
      <Sources items={how.sources} />
    </article>
  );
}

export function Makers({ makers, compact }: { makers: Maker[]; compact?: boolean }) {
  return (
    <ul className={cn("tc-makers", compact && "is-compact")}>
      {makers.map((m) => {
        const inner = (
          <>
            <CompanyLogo company={{ website: `https://${m.website}`, logo_path: null }} name={m.name} size={compact ? 18 : 22} />
            <span>{m.name}</span>
          </>
        );
        return <li key={m.name}>{m.slug ? <Link href={`/companies/${m.slug}`}>{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="tc-fact">
      <span className="mono">{label}</span>
      <b>{value}</b>
    </span>
  );
}
