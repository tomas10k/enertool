"use client";

import { useState } from "react";
import { CHECK_IN, MODELS } from "@/lib/study/learn/gridModels";
import { cn } from "@/lib/utils";

/** Slide 18 as a self test: guess each cell in your head, then tap to check. */
export function CheckIn() {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const all = CHECK_IN.questions.length * MODELS.length;
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div className="ci">
      {CHECK_IN.questions.map((q, qi) => (
        <div key={q} className="ci-row">
          <h4 className="ci-q">{q}</h4>
          <div className="ci-cells">
            {MODELS.map((m) => {
              const k = `${qi}:${m.key}`;
              const shown = open.has(k);
              return (
                <button key={k} type="button" className={cn("ci-cell", `model-${m.key}`, shown && "is-open")} onClick={() => toggle(k)} aria-expanded={shown}>
                  <span className="ci-region mono">{m.name}</span>
                  <span className="ci-answer">{shown ? CHECK_IN.answers[m.key][qi] : "?"}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="ci-foot">
        <button type="button" className="sc-btn is-ghost" onClick={() => setOpen(open.size === all ? new Set() : new Set(CHECK_IN.questions.flatMap((_, qi) => MODELS.map((m) => `${qi}:${m.key}`))))}>
          {open.size === all ? "Hide all" : "Show all"}
        </button>
        {open.size === all && <p className="ci-pattern"><b>Pattern:</b> {CHECK_IN.pattern}</p>}
      </div>
    </div>
  );
}
