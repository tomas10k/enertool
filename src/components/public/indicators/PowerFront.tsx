"use client";

import { useRef, useState } from "react";
import { formatAsOf, formatChangeShort } from "@/lib/indicatorFormat";
import type { GridRow, Indicator } from "@/lib/public/settings";

// Categorical slots in fixed order, keyed to the hub (never its rank), stepped for
// the dark callout and validated with the dataviz palette check (CVD and contrast).
export const HUB_COLORS: Record<string, string> = {
  caiso_np15: "#338ced",
  ercot_north: "#e76624",
  pjm_west: "#00a888",
  miso_indiana: "#d28e05",
  nyiso_zone_j: "#e24d8b",
  isone_mass: "#0aac23",
  spp_south: "#9887ef",
};

const mw = (n: number | null) => (n === null ? "n/a" : Math.round(Number(n)).toLocaleString("en-US"));

function gridTime(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric" }) + " PT";
}

// The power card's face: two pages side by side that scroll (swipe on a phone):
// hub prices, then the ISO overview (load, net load, price, main source). A tap
// opens the callout; the dots switch pages.
export function PowerFront({ hubs, grid, format }: { hubs: Indicator[]; grid: GridRow[]; format: (n: number) => string }) {
  const pager = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const rows = [...hubs].sort((a, b) => Number(b.value ?? -Infinity) - Number(a.value ?? -Infinity));
  const asOf = formatAsOf(hubs.map((h) => h.as_of).filter(Boolean).sort().at(-1) ?? null);
  const priceOf = new Map(hubs.map((h) => [h.slug, h.value]));
  // Same row order on both pages: by hub price, highest first.
  const rank = new Map(rows.map((h, i) => [h.slug, i]));
  const gridRows = [...grid].sort((a, b) => (rank.get(a.hub_slug ?? "") ?? 99) - (rank.get(b.hub_slug ?? "") ?? 99));
  const pages = grid.length ? 2 : 1;
  const go = (i: number) => pager.current?.scrollTo({ left: i * pager.current.clientWidth, behavior: "smooth" });

  return (
    <div className="power-front">
      <div
        ref={pager}
        className="power-pager"
        data-opens-callout
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        <section className="power-page indicator-cell-body" aria-label="Hub prices">
          <div className="indicator-label mono">
            <span>Power, day ahead</span>
            <span>$/MWh</span>
          </div>
          <table className="power-table mono">
            <thead>
              <tr>
                <th scope="col">Hub</th>
                <th scope="col" className="power-region">Region</th>
                <th scope="col" className="num">Price</th>
                <th scope="col" className="num">1D</th>
                <th scope="col" className="num">1W</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((h) => (
                <tr key={h.slug}>
                  <th scope="row">
                    <span className="chart-swatch" style={{ background: HUB_COLORS[h.slug] }} aria-hidden />
                    {h.label}
                  </th>
                  <td className="power-region">{h.region}</td>
                  <td className="num power-price">{h.value === null ? "n/a" : format(Number(h.value))}</td>
                  <td className="num">{formatChangeShort(h.change_value, h.change_unit)}</td>
                  <td className="num">{formatChangeShort(h.change_1w, h.change_unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {asOf && <div className="indicator-asof mono">Delivery day {asOf}</div>}
        </section>
        {grid.length > 0 && (
          <section className="power-page indicator-cell-body" aria-label="Grid overview">
            <div className="indicator-label mono">
              <span>Grid overview</span>
              <span>MW</span>
            </div>
            <table className="power-table mono">
              <thead>
                <tr>
                  <th scope="col">ISO</th>
                  <th scope="col" className="num">Load</th>
                  <th scope="col" className="num power-netload">Net load</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col" className="power-source">Top fuel</th>
                </tr>
              </thead>
              <tbody>
                {gridRows.map((g) => {
                  const price = g.hub_slug ? priceOf.get(g.hub_slug) : null;
                  return (
                    <tr key={g.iso}>
                      <th scope="row">
                        <span className="chart-swatch" style={{ background: g.hub_slug ? HUB_COLORS[g.hub_slug] : undefined }} aria-hidden />
                        {g.label}
                      </th>
                      <td className="num">{mw(g.load_mw)}</td>
                      <td className="num power-netload">{mw(g.net_load_mw)}</td>
                      <td className="num">{price === null || price === undefined ? "n/a" : format(Number(price))}</td>
                      <td className="power-source">{g.main_source ?? "n/a"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="indicator-asof mono">
              Top fuel: the source making the most power that hour. Load and fuel: EIA hourly grid monitor
              {gridTime(grid[0]?.period ?? null) ? `, ${gridTime(grid[0]!.period)}` : ""}. Price: day ahead at the ISO&apos;s main hub.
            </div>
          </section>
        )}
      </div>
      {pages > 1 && (
        <div className="power-dots" role="tablist" aria-label="Power card pages">
          {["Hub prices", "Grid overview"].map((name, i) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={page === i}
              aria-label={name}
              className={page === i ? "is-active" : ""}
              onClick={(e) => {
                e.stopPropagation();
                go(i);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
