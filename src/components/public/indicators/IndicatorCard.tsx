"use client";

import { useState } from "react";
import { formatAsOf, formatChangeShort, formatIndicatorValue } from "@/lib/indicatorFormat";
import { availableWindows, windowChange, windowPoints, type Point, type Window } from "@/lib/indicators/series";
import type { Indicator } from "@/lib/public/settings";
import { FlipCard } from "./FlipCard";
import { LineChart } from "./LineChart";
import { RangeBar } from "./RangeBar";
import { RangeTabs } from "./RangeTabs";

const CHANGES = [
  ["1D", "change_value"],
  ["1W", "change_1w"],
  ["1M", "change_1m"],
  ["1Y", "change_1y"],
] as const;

const LINE = "#338ced";

export function formatterFor(ind: Pick<Indicator, "value_prefix" | "decimals" | "change_value" | "change_unit">) {
  return (n: number) => formatIndicatorValue({ ...ind, value: n }) ?? "";
}

// One market indicator: the reading and its 1Y range on the front, a chart with
// range tabs and a line on what the number means on the back.
export function IndicatorCard({ ind, daily, intraday }: { ind: Indicator; daily: Point[]; intraday: Point[] }) {
  const windows = availableWindows(intraday.length > 1);
  const [win, setWin] = useState<Window>("1M");
  const format = formatterFor(ind);
  const value = formatIndicatorValue(ind);
  const asOf = formatAsOf(ind.as_of);
  const points = windowPoints(win, daily, intraday);
  const delta = windowChange(points, ind.change_unit);

  const front = (
    <div className="indicator-cell-body">
      <div className="indicator-label mono">
        <span>{ind.label}</span>
        <span>{ind.code}</span>
      </div>
      <div>
        <span className={value ? "indicator-price" : "indicator-price is-empty"}>{value ?? "n/a"}</span>
        {value && ind.unit && <span className="indicator-unit mono">{ind.unit}</span>}
      </div>
      <dl className="indicator-changes mono">
        {CHANGES.map(([label, key]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatChangeShort(ind[key], ind.change_unit)}</dd>
          </div>
        ))}
      </dl>
      <RangeBar value={ind.value} low={ind.low_1y} high={ind.high_1y} format={format} />
      {asOf && (
        <div className="indicator-asof mono" title={ind.is_estimate ? "Estimated from SPY until the official close posts" : undefined}>
          As of {asOf}
          {ind.is_estimate && " · est."}
        </div>
      )}
    </div>
  );

  const back = (
    <div className="flip-back-body">
      <div className="flip-back-row">
        <RangeTabs windows={windows} value={win} onChange={setWin} />
        <span className="mono chart-delta">{formatChangeShort(delta, ind.change_unit)}</span>
      </div>
      <LineChart series={[{ key: ind.slug, label: ind.label, color: LINE, points }]} format={format} intraday={win === "1D"} label={`${ind.label}, ${win}`} />
      {ind.explainer && <p className="flip-explainer">{ind.explainer}</p>}
    </div>
  );

  return <FlipCard label={ind.label} front={front} back={back} className="indicator-cell" />;
}
