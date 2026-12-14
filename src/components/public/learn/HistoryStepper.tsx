"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { HISTORY } from "@/lib/study/learn/grid";
import { cn } from "@/lib/utils";
import { ChainBar } from "./ChainBar";
import { Sources } from "./Sources";

/** Bold the leading date ("1935:") so the eye can scan the years. */
function fact(text: string) {
  const m = /^([^:]{1,24}): /.exec(text);
  if (!m) return text;
  const rest = text.slice(m[0].length);
  return (
    <>
      <b className="hs-when">{m[1]}</b> {rest.charAt(0).toUpperCase() + rest.slice(1)}
    </>
  );
}

/** Six steps from Edison to today; each shows how the chain changed hands. Arrow keys work. */
export function HistoryStepper() {
  const [i, setI] = useState(0);
  const step = HISTORY[i]!;
  const go = (n: number) => setI(Math.max(0, Math.min(HISTORY.length - 1, n)));

  return (
    <div
      className="hs"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(i + 1);
        if (e.key === "ArrowLeft") go(i - 1);
      }}
    >
      <ol className="hs-rail">
        {HISTORY.map((s, n) => (
          <li key={s.title}>
            <button type="button" className={cn("hs-dot", n === i && "is-now", n < i && "is-past")} onClick={() => go(n)} aria-current={n === i ? "step" : undefined}>
              <span className="hs-num mono">{n + 1}</span>
              <span className="hs-name">{s.title}</span>
            </button>
          </li>
        ))}
      </ol>

      <div key={i} className="hs-body">
        <span className="hs-years mono">{step.years}</span>
        <h3 className="hs-title">{step.title}</h3>
        <ChainBar chain={step.chain} />
        <ul className="hs-facts">
          {step.facts.map((f) => (
            <li key={f}>{fact(f)}</li>
          ))}
        </ul>
        <p className="hs-hook">{step.hook}</p>
        <Sources items={step.sources} />
      </div>

      <div className="hs-nav">
        <button type="button" className="sc-btn is-ghost" onClick={() => go(i - 1)} disabled={i === 0}>
          <ChevronLeft size={18} aria-hidden /> Back
        </button>
        <button type="button" className="sc-btn is-go" onClick={() => go(i + 1)} disabled={i === HISTORY.length - 1}>
          Next <ChevronRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
