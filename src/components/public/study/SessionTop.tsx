import { Flame } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CardResult } from "./types";

/** Streak on the left, one segment per card (green right, red missed), count on the right. */
export function SessionTop({ results, total, index, streak }: { results: CardResult[]; total: number; index: number; streak: number | null }) {
  return (
    <div className="st-top">
      {streak !== null ? (
        <span className={cn("st-streak", streak > 0 && "is-on")} title="Day streak">
          <Flame size={16} strokeWidth={2.2} aria-hidden />
          <span className="mono">{streak}</span>
        </span>
      ) : (
        <span className="st-tag mono">Practice</span>
      )}
      <div className="st-segments" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn("st-seg", results[i] && (results[i]!.isCorrect ? "is-right" : "is-wrong"), i === index && "is-now")}
          />
        ))}
      </div>
      <span className="st-count mono">{Math.min(index + 1, total)}/{total}</span>
    </div>
  );
}
