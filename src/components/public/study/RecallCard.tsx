"use client";

import { useEffect, useRef, useState } from "react";
import type { Confidence } from "@/lib/study/schedule";
import type { StudyItem } from "@/lib/study/session";
import { topicLabel } from "@/lib/study/stats";
import { cn } from "@/lib/utils";
import { Explanation } from "./Explanation";
import { plainKey, type CardResult } from "./types";

/**
 * Recall: answer in your head, tap to turn the card, then say how it went.
 * Used for concepts and for questions whose memory lasts ten days or more.
 */
export function RecallCard({ item, onDone, onFlag }: { item: StudyItem; onDone: (r: CardResult) => void; onFlag?: () => void }) {
  const [shown, setShown] = useState(false);
  const shownAt = useRef(0);
  const revealMs = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const reveal = () => {
    if (shown) return;
    revealMs.current = Math.round(performance.now() - shownAt.current);
    setShown(true);
  };
  const rate = (r: "forgot" | Confidence) =>
    onDone({ topic: item.topic, isCorrect: r !== "forgot", confidence: r === "forgot" ? null : r, ms: revealMs.current });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!plainKey(e)) return;
      if (!shown && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        reveal();
      } else if (shown && e.key === "1") rate("forgot");
      else if (shown && e.key === "2") rate("unsure");
      else if (shown && e.key === "3") rate("knew");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const front = item.type === "concept" ? `What is ${item.name}?` : item.prompt;
  const topic = item.type === "question" && item.origin === "news" ? "news" : item.topic;

  return (
    <section className="sc-card">
      <button type="button" className={cn("sc-flip", shown && "is-turned")} onClick={reveal} aria-label={shown ? "Answer shown" : "Show the answer"}>
        <span className="sc-flip-inner">
          <span className="sc-face sc-front">
            <span className="sc-topic mono">{topicLabel(topic)} · from memory</span>
            <span className="sc-prompt">{front}</span>
            <span className="sc-tap mono">Answer in your head, then tap</span>
          </span>
          <span className="sc-face sc-back" aria-hidden={!shown}>
            {item.type === "concept" ? (
              <>
                <span className="sc-topic mono">{item.name}</span>
                <span className="sc-answer">{item.summary}</span>
                {item.memory_hook && <span className="sc-hook">{item.memory_hook}</span>}
              </>
            ) : (
              <>
                <span className="sc-topic mono">Answer</span>
                <span className="sc-answer">{item.answer}</span>
              </>
            )}
          </span>
        </span>
      </button>

      {shown && (
        <div className="sc-feedback is-neutral">
          {item.type === "question" ? (
            <Explanation text={item.explanation} source={item.source} topic={item.origin === "news" ? undefined : item.topic} subtopic={item.subtopic} />
          ) : (
            <Explanation text={null} source={null} topic={item.topic} />
          )}
          {item.type === "concept" && item.examples && <p className="sc-source mono">Examples: {item.examples}</p>}
          <div className="sc-actions is-three">
            <button type="button" className="sc-btn is-miss" onClick={() => rate("forgot")}>Forgot</button>
            <button type="button" className="sc-btn is-ghost" onClick={() => rate("unsure")}>Partly</button>
            <button type="button" className="sc-btn is-go" onClick={() => rate("knew")}>Got it</button>
          </div>
          {onFlag && <button type="button" className="sc-flag mono" onClick={onFlag}>Report a bad question</button>}
        </div>
      )}
    </section>
  );
}
