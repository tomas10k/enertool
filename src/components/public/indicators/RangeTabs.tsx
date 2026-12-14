"use client";

import type { Window } from "@/lib/indicators/series";

// The time range picker on a card's back: one row of small tabs.
export function RangeTabs({ windows, value, onChange }: { windows: Window[]; value: Window; onChange: (w: Window) => void }) {
  return (
    <div className="range-tabs mono" role="group" aria-label="Chart range">
      {windows.map((w) => (
        <button key={w} type="button" aria-pressed={w === value} className={w === value ? "is-active" : ""} onClick={() => onChange(w)}>
          {w}
        </button>
      ))}
    </div>
  );
}
