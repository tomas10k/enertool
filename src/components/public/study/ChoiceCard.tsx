"use client";

import { ArrowRight, Check, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Confidence } from "@/lib/study/schedule";
import { shuffleOptions, type QuestionItem } from "@/lib/study/session";
import { topicLabel } from "@/lib/study/stats";
import { cn } from "@/lib/utils";
import { Explanation } from "./Explanation";
import { plainKey, type CardResult } from "./types";

const LETTERS = ["A", "B", "C", "D"];

/**
 * Multiple choice. Tap an option (or keys 1 to 4). Right: "Knew it" or "Guessed",
 * so a lucky guess is not scheduled like a known fact. Wrong: see why, then Next.
 */
export function ChoiceCard({ item, onDone, onFlag }: { item: QuestionItem; onDone: (r: CardResult) => void; onFlag?: () => void }) {
  const { options, correctIndex } = useMemo(() => shuffleOptions(item.answer, item.distractors), [item]);
  const [picked, setPicked] = useState<number | null>(null);
  const shownAt = useRef(0);
  const answeredMs = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const answered = picked !== null;
  const isCorrect = picked === correctIndex;
  const pick = (i: number) => {
    if (answered) return;
    answeredMs.current = Math.round(performance.now() - shownAt.current);
    setPicked(i);
  };
  const finish = (confidence: Confidence | null) =>
    onDone({ topic: item.topic, isCorrect, confidence: isCorrect ? confidence : null, ms: answeredMs.current });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!plainKey(e)) return;
      if (!answered) {
        const n = Number(e.key);
        if (n >= 1 && n <= options.length) pick(n - 1);
      } else if (isCorrect && (e.key === "k" || e.key === "Enter")) finish("knew");
      else if (isCorrect && (e.key === "g" || e.key === "u")) finish("unsure");
      else if (!isCorrect && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        finish(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <section className="sc-card">
      <div className="sc-question">
        <span className="sc-topic mono">{topicLabel(item.origin === "news" ? "news" : item.topic)}</span>
        <h2 className="sc-prompt">{item.prompt}</h2>
      </div>

      <ol className="sc-options">
        {options.map((o, i) => {
          const right = answered && i === correctIndex;
          const wrong = answered && picked === i && !isCorrect;
          return (
            <li key={o}>
              <button
                type="button"
                className={cn("sc-option", right && "is-right", wrong && "is-wrong", answered && !right && !wrong && "is-dim")}
                onClick={() => pick(i)}
                disabled={answered}
              >
                <span className="sc-letter">{right ? <Check size={16} strokeWidth={3} /> : wrong ? <X size={16} strokeWidth={3} /> : LETTERS[i]}</span>
                <span className="sc-text">{o}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {answered && (
        <div className={cn("sc-feedback", isCorrect ? "is-right" : "is-wrong")} aria-live="polite">
          <p className="sc-verdict">{isCorrect ? "Correct" : "Not quite"}</p>
          <Explanation text={item.explanation} source={item.source} topic={item.origin === "news" ? undefined : item.topic} subtopic={item.subtopic} />
          <div className="sc-actions">
            {isCorrect ? (
              <>
                <button type="button" className="sc-btn is-ghost" onClick={() => finish("unsure")}>I guessed</button>
                <button type="button" className="sc-btn is-go" onClick={() => finish("knew")}>I knew it</button>
              </>
            ) : (
              <button type="button" className="sc-btn is-go" onClick={() => finish(null)} autoFocus>
                Next <ArrowRight size={18} />
              </button>
            )}
          </div>
          {onFlag && <button type="button" className="sc-flag mono" onClick={onFlag}>Report a bad question</button>}
        </div>
      )}
    </section>
  );
}
