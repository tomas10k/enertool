"use client";

import { Flame } from "lucide-react";
import { topicLabel, type StudyStats, type TopicMastery } from "@/lib/study/stats";
import type { CardResult } from "./types";

/** Score, streak, mastery per topic and what comes back tomorrow. */
export function SessionEnd({
  results,
  stats,
  mastery,
  dueTomorrow,
  saveError,
  onAgain,
}: {
  results: CardResult[];
  stats?: StudyStats;
  mastery?: TopicMastery[];
  dueTomorrow?: number;
  saveError?: string | null;
  onAgain?: () => void;
}) {
  const right = results.filter((r) => r.isCorrect).length;
  const streak = stats ? stats.streak + (stats.playedToday ? 0 : 1) : null;

  return (
    <section className="se">
      <p className="se-label mono">Done for today</p>
      <p className="se-score">
        {right}<span>/{results.length}</span>
      </p>
      {streak !== null && (
        <p className="se-streak">
          <Flame size={20} strokeWidth={2.2} aria-hidden /> {streak} day streak
        </p>
      )}
      {dueTomorrow ? <p className="se-next mono">{dueTomorrow} cards come back tomorrow</p> : null}
      {saveError && <p className="study-error">{saveError} Some answers may not be saved.</p>}

      {mastery && mastery.length > 0 && (
        <div className="mastery">
          {mastery.map((m) => (
            <div key={m.topic} className="mastery-row">
              <span className="mastery-label">{topicLabel(m.topic)}</span>
              <span className="mastery-bar" aria-label={`${m.mastered} of ${m.total} known, ${m.seen} seen`}>
                <span className="mastery-seen" style={{ width: `${(m.seen / m.total) * 100}%` }} />
                <span className="mastery-done" style={{ width: `${(m.mastered / m.total) * 100}%` }} />
              </span>
              <span className="mastery-count mono">{m.mastered}/{m.total}</span>
            </div>
          ))}
        </div>
      )}

      {onAgain && (
        <div className="sc-actions is-center">
          <button type="button" className="sc-btn is-go" onClick={onAgain}>Play 10 more</button>
        </div>
      )}
    </section>
  );
}
