"use client";

import { useState } from "react";
import { availableWindows, windowPoints, type Point, type Window } from "@/lib/indicators/series";
import type { GridRow, Indicator } from "@/lib/public/settings";
import { FlipCard } from "./FlipCard";
import { formatterFor } from "./IndicatorCard";
import { LineChart, type ChartSeries } from "./LineChart";
import { HUB_COLORS, PowerFront } from "./PowerFront";
import { RangeTabs } from "./RangeTabs";

const EXPLAINER = "Day ahead wholesale price at each region's main trading hub, averaged over the 24 hours of delivery. Wide gaps between hubs point to tight grids or congestion.";

// The power panel: hub prices and the ISO overview on the front (PowerFront),
// one line per hub (toggleable) on the back.
export function PowerCard({ hubs, grid, daily, intraday }: { hubs: Indicator[]; grid: GridRow[]; daily: Record<string, Point[]>; intraday: Record<string, Point[]> }) {
  const hasIntraday = hubs.some((h) => (intraday[h.slug]?.length ?? 0) > 1);
  const [win, setWin] = useState<Window>("1M");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const rows = [...hubs].sort((a, b) => (Number(b.value ?? -Infinity) - Number(a.value ?? -Infinity)));
  const format = formatterFor(hubs[0] ?? { value_prefix: "$", decimals: 2, change_value: null, change_unit: "%" });

  const series: ChartSeries[] = rows
    .filter((h) => !hidden.has(h.slug))
    .map((h) => ({ key: h.slug, label: h.label, color: HUB_COLORS[h.slug] ?? "#9c9c9c", points: windowPoints(win, daily[h.slug] ?? [], intraday[h.slug] ?? []) }));

  const back = (
    <div className="flip-back-body">
      <div className="flip-back-row">
        <RangeTabs windows={availableWindows(hasIntraday)} value={win} onChange={setWin} />
      </div>
      <div className="hub-toggles mono" role="group" aria-label="Hubs shown">
        {rows.map((h) => {
          const on = !hidden.has(h.slug);
          return (
            <button
              key={h.slug}
              type="button"
              aria-pressed={on}
              className={on ? "" : "is-off"}
              onClick={() =>
                setHidden((prev) => {
                  const next = new Set(prev);
                  if (on) next.add(h.slug);
                  else next.delete(h.slug);
                  return next;
                })
              }
            >
              <span className="chart-swatch" style={{ background: HUB_COLORS[h.slug] }} aria-hidden />
              {h.label}
            </button>
          );
        })}
      </div>
      <LineChart series={series} format={format} intraday={win === "1D"} label={`Power hub prices, ${win}`} />
      <p className="flip-explainer">{EXPLAINER}</p>
    </div>
  );

  return <FlipCard label="Power prices" front={<PowerFront hubs={hubs} grid={grid} format={format} />} back={back} className="indicator-cell power-cell" />;
}
