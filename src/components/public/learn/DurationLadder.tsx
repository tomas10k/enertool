"use client";

import { useState } from "react";
import { FAMILY_LABEL, fitsJob, JOBS, ladderX, TECHS } from "@/lib/study/learn/storage";
import { HOW } from "@/lib/study/learn/storageTechs";
import { cn } from "@/lib/utils";
import { Makers } from "./TechCards";

const TICKS = [1, 4, 10, 24, 100];

/** Every storage technology on one log scale of hours, with who builds it. Pick a job to see what fits; tap a row to read how it works. */
export function DurationLadder() {
  const [jobKey, setJobKey] = useState<string | null>(null);
  const job = JOBS.find((j) => j.key === jobKey) ?? null;

  return (
    <div className="dl">
      <div className="dl-jobs" role="group" aria-label="Pick a job">
        <span className="dl-ask mono">What is the job?</span>
        {JOBS.map((j) => (
          <button key={j.key} type="button" aria-pressed={j.key === jobKey} className={cn("dl-job", j.key === jobKey && "is-on")} onClick={() => setJobKey(j.key === jobKey ? null : j.key)}>
            {j.label}
          </button>
        ))}
      </div>
      {job && <p className="dl-why">{job.why}</p>}

      <div className="dl-chart">
        <div className="dl-axis" aria-hidden>
          {TICKS.map((h) => (
            <span key={h} style={{ left: `${ladderX(h) * 100}%` }}>
              {h}h
            </span>
          ))}
          {job && !job.heat && <i className="dl-need" style={{ left: `${ladderX(job.hours) * 100}%` }} />}
        </div>
        {TECHS.map((t) => {
          const fits = job ? fitsJob(t, job) : true;
          const left = ladderX(t.hours[0]);
          const width = Math.max(0.03, ladderX(t.hours[1]) - left);
          return (
            <a key={t.slug} href={`#tech-${t.slug}`} className={cn("dl-row", !fits && "is-out", job && fits && "is-fit")}>
              <span className="dl-name">{t.name}</span>
              <span className="dl-track">
                <span className={cn("dl-bar", `fam-${t.family}`)} style={{ left: `${left * 100}%`, width: `${width * 100}%` }}>
                  <span className="dl-rte mono">{t.rte[0]} to {t.rte[1]}%{t.heatOut ? " heat" : ""}</span>
                </span>
              </span>
              <Makers makers={HOW[t.slug]!.makers.slice(0, 3)} compact />
            </a>
          );
        })}
        <p className="dl-legend mono">
          Bar = typical hours at full power. Label = round trip efficiency. Right: who builds it. Tap a row for how it works.
          {Object.entries(FAMILY_LABEL).map(([f, l]) => (
            <span key={f}>
              <i className={cn("dl-swatch", `fam-${f}`)} /> {l}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
