import { rangeLabel, rangePosition } from "@/lib/indicators/range";

// Where today sits between the 1Y low and high: a thin track, a dot for today,
// the two ends labeled, and "Near 1Y high/low" in the top or bottom 15%.
export function RangeBar({ value, low, high, format }: { value: number | null; low: number | null; high: number | null; format: (n: number) => string }) {
  const position = rangePosition(value === null ? null : Number(value), low === null ? null : Number(low), high === null ? null : Number(high));
  if (position === null || low === null || high === null) return null;
  const label = rangeLabel(position);
  return (
    <div className="range-bar mono" aria-label={`1 year range ${format(Number(low))} to ${format(Number(high))}${label ? `, ${label.toLowerCase()}` : ""}`}>
      <div className="range-track" aria-hidden>
        <span className="range-dot" style={{ left: `${position * 100}%` }} />
      </div>
      <div className="range-ends" aria-hidden>
        <span>{format(Number(low))}</span>
        <span className="range-flag">{label ?? "1Y range"}</span>
        <span>{format(Number(high))}</span>
      </div>
    </div>
  );
}
