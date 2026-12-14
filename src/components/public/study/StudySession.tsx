"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { flagQuestion, recordAnswer } from "@/app/(public)/study/actions";
import { buildPractice, type QuestionItem, type SessionCard } from "@/lib/study/session";
import type { StudyStats, TopicMastery } from "@/lib/study/stats";
import { ChoiceCard } from "./ChoiceCard";
import { RecallCard } from "./RecallCard";
import { SessionEnd } from "./SessionEnd";
import { SessionTop } from "./SessionTop";
import type { CardResult } from "./types";

const PRACTICE_SIZE = 10;
const noopSubscribe = () => () => {};

type Props =
  | { owner: true; cards: SessionCard[]; stats: StudyStats; mastery: TopicMastery[]; dueTomorrow: number }
  | { owner: false; pool: QuestionItem[] };

/** One card at a time: answer, see why, rate, next. Missed cards come back once at the end. */
export function StudySession(props: Props) {
  const [queue, setQueue] = useState<SessionCard[] | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<CardResult[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const requeued = useRef(new Set<string>());

  // Shuffles run on the client only, after hydration, so server and client HTML match.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const fresh = () => (props.owner ? props.cards : buildPractice(props.pool, PRACTICE_SIZE));
  if (hydrated && queue === null) setQueue(fresh());

  const start = () => {
    requeued.current = new Set();
    setResults([]);
    setIndex(0);
    setQueue(fresh());
  };

  if (!queue) return <div className="study"><div className="sc-skeleton" /></div>;
  if (!queue.length) {
    return (
      <p className="sheet-empty">
        {props.owner ? "Nothing due right now. New cards arrive tomorrow, with the morning's news questions." : "Study cards are coming soon."}
      </p>
    );
  }

  const done = index >= queue.length;
  if (done) {
    return props.owner ? (
      <SessionEnd results={results} stats={props.stats} mastery={props.mastery} dueTomorrow={props.dueTomorrow} saveError={saveError} />
    ) : (
      <SessionEnd results={results} onAgain={start} />
    );
  }

  const card = queue[index]!;
  const key = `${card.item.type}:${card.item.id}`;

  const onDone = (r: CardResult) => {
    setResults((prev) => [...prev, r]);
    if (props.owner) {
      recordAnswer({ itemType: card.item.type, itemId: card.item.id, mode: card.mode, isCorrect: r.isCorrect, confidence: r.confidence, ms: r.ms })
        .then((res) => !res.ok && setSaveError(res.error))
        .catch(() => setSaveError("Could not save an answer. Check your connection."));
    }
    // A miss comes back once at the end of the sitting (short term relearning).
    if (!r.isCorrect && !requeued.current.has(key)) {
      requeued.current.add(key);
      setQueue((q) => [...q!, { ...card, mode: "choice", isNew: false }]);
    }
    setIndex((i) => i + 1);
  };

  const onFlag = props.owner && card.item.type === "question"
    ? () => {
        void flagQuestion(card.item.id);
        setIndex((i) => i + 1);
      }
    : undefined;

  // The streak ticks up with the first answer of the day.
  const streak = props.owner ? props.stats.streak + (!props.stats.playedToday && results.length > 0 ? 1 : 0) : null;

  return (
    <div className="study">
      <SessionTop results={results} total={queue.length} index={index} streak={streak} />
      {card.mode === "recall" ? (
        <RecallCard key={`${key}:${index}`} item={card.item} onDone={onDone} onFlag={onFlag} />
      ) : card.item.type === "question" ? (
        <ChoiceCard key={`${key}:${index}`} item={card.item} onDone={onDone} onFlag={onFlag} />
      ) : null}
      {saveError && <p className="study-error">{saveError}</p>}
    </div>
  );
}
