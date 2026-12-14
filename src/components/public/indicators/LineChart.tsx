"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Point } from "@/lib/indicators/series";

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  points: Point[];
}

const PAD = { top: 10, right: 52, bottom: 20, left: 2 };

const ms = (t: string) => Date.parse(t.length === 10 ? `${t}T12:00:00Z` : t);

function formatTime(t: string, intraday: boolean): string {
  const d = new Date(ms(t));
  return intraday
    ? d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "2-digit" });
}

/** Nearest point to time x (points sorted ascending). */
function nearest(points: Point[], x: number): Point | null {
  let best: Point | null = null;
  let gap = Infinity;
  for (const p of points) {
    const g = Math.abs(ms(p.t) - x);
    if (g < gap) [best, gap] = [p, g];
  }
  return best;
}

// A thin line chart for the back of a home card: 2px lines on a recessive grid,
// min and max ticks on the right, start and end dates below, and a crosshair that
// snaps to the nearest time with one readout listing every series there.
// Arrow keys move the crosshair when the chart has focus.
export function LineChart({ series, format, intraday, label, height = 280 }: { series: ChartSeries[]; format: (n: number) => string; intraday: boolean; label: string; height?: number }) {
  const H = height;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hoverX, setHoverX] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const all = series.flatMap((s) => s.points);
  if (all.length < 2) {
    return <div ref={box} className="chart-empty mono" style={{ minHeight: H }}>Not enough data for this range yet.</div>;
  }
  const times = [...new Set(all.map((p) => ms(p.t)))].sort((a, b) => a - b);
  const [t0, t1] = [times[0]!, times[times.length - 1]!];
  let lo = Math.min(...all.map((p) => p.v));
  let hi = Math.max(...all.map((p) => p.v));
  if (hi === lo) [lo, hi] = [lo - 1, hi + 1];
  const padY = (hi - lo) * 0.08;
  [lo, hi] = [lo - padY, hi + padY];

  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const path = (pts: Point[]) => pts.map((p, i) => `${i ? "L" : "M"}${x(ms(p.t)).toFixed(1)},${y(p.v).toFixed(1)}`).join("");

  const toTime = (px: number) => t0 + ((px - PAD.left) / plotW) * (t1 - t0);
  const snapped = hoverX === null ? null : times.reduce((a, b) => (Math.abs(b - hoverX) < Math.abs(a - hoverX) ? b : a));
  const readout = snapped === null ? [] : series.map((s) => ({ s, p: nearest(s.points, snapped) })).filter((r) => r.p);
  const yTicks = [hi - padY, lo + padY];

  const step = (dir: 1 | -1) => {
    const i = snapped === null ? (dir === 1 ? -1 : times.length) : times.indexOf(snapped);
    const next = times[Math.min(times.length - 1, Math.max(0, i + dir))]!;
    setHoverX(next);
  };

  return (
    <div ref={box} className="line-chart" style={{ minHeight: H }}>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`${label}, ${formatTime(all[0]!.t, intraday)} to ${formatTime(all[all.length - 1]!.t, intraday)}`}
          tabIndex={0}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHoverX(toTime(e.clientX - r.left));
          }}
          onPointerDown={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHoverX(toTime(e.clientX - r.left));
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setHoverX(null);
          }}
          onBlur={() => setHoverX(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              step(e.key === "ArrowRight" ? 1 : -1);
            }
          }}
        >
          {yTicks.map((v) => (
            <g key={v} className="chart-grid">
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)} />
              <text x={PAD.left + plotW + 6} y={y(v) + 3}>{format(v)}</text>
            </g>
          ))}
          <g className="chart-axis">
            <text x={PAD.left} y={H - 4}>{formatTime(all.reduce((a, p) => (ms(p.t) < ms(a.t) ? p : a)).t, intraday)}</text>
            <text x={PAD.left + plotW} y={H - 4} textAnchor="end">{formatTime(all.reduce((a, p) => (ms(p.t) > ms(a.t) ? p : a)).t, intraday)}</text>
          </g>
          {series.map((s) => (
            <path key={s.key} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {snapped !== null && (
            <g className="chart-cross">
              <line x1={x(snapped)} x2={x(snapped)} y1={PAD.top} y2={PAD.top + plotH} />
              {readout.map(({ s, p }) => (
                <circle key={s.key} cx={x(ms(p!.t))} cy={y(p!.v)} r={4} fill={s.color} />
              ))}
            </g>
          )}
        </svg>
      )}
      {snapped !== null && readout.length > 0 && (
        <div className="chart-tip mono" style={{ left: Math.min(Math.max(x(snapped), 70), width - 70) }} aria-live="polite">
          <div className="chart-tip-time">{formatTime(readout[0]!.p!.t, intraday)}</div>
          {readout.map(({ s, p }) => (
            <div key={s.key} className="chart-tip-row">
              {series.length > 1 && <span className="chart-swatch" style={{ background: s.color }} />}
              {series.length > 1 && <span className="chart-tip-label">{s.label}</span>}
              <span>{format(p!.v)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
