import { BookOpen } from "lucide-react";
import { learnHref } from "@/lib/study/learn/links";

/** Why the answer is right, with its source and the Learn section that teaches it: shown after every answer. */
export function Explanation({ text, source, topic, subtopic }: { text: string | null; source: string | null; topic?: string; subtopic?: string | null }) {
  const learn = topic ? learnHref(topic, subtopic) : null;
  if (!text && !source && !learn) return null;
  return (
    <div className="sc-why">
      {text && <p>{text}</p>}
      {source && <p className="sc-source mono">{source}</p>}
      {learn && (
        // A new tab, so the sitting is not lost.
        <a href={learn} target="_blank" rel="noopener" className="sc-learn">
          <BookOpen size={15} aria-hidden /> Learn this
        </a>
      )}
    </div>
  );
}
