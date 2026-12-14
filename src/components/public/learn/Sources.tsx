import type { Source } from "@/lib/study/learn/sources";

/** "Sources:" line under a section or card. Links open in a new tab. */
export function Sources({ items }: { items: Source[] }) {
  if (!items.length) return null;
  return (
    <p className="ls-src">
      <span className="mono">Sources</span>
      {items.map((s, i) => (
        <span key={s.label}>
          {i > 0 && " · "}
          {s.url ? (
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              {s.label}
            </a>
          ) : (
            s.label
          )}
        </span>
      ))}
    </p>
  );
}
