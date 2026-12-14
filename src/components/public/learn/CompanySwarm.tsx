"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { CompanyLogo } from "@/components/public/CompanyLogo";
import { AXIS_TICKS, LANES, laneHeight, layoutLane, topByLane, valueX } from "@/lib/study/learn/swarm";
import { cn } from "@/lib/utils";

export interface SwarmCompany {
  slug: string;
  name: string;
  website: string | null;
  logo_path: string | null;
  category: string;
  what_they_do: string | null;
  valuationM: number;
  valuation_as_of: string | null;
}

const money = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(m >= 10_000 ? 0 : 1)}B` : `$${Math.round(m)}M`);
const tick = (m: number) => (m >= 1000 ? `$${m / 1000}B` : `$${m}M`);

/** One lane per space; further right = higher valuation, bigger = higher valuation. Tap a logo to learn it. */
export function CompanySwarm({ companies }: { companies: SwarmCompany[] }) {
  const [width, setWidth] = useState(0);
  const [perLane, setPerLane] = useState(8);
  const [picked, setPicked] = useState<SwarmCompany | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  // Measure the lane width; the layout depends on it.
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lanes = useMemo(() => {
    const top = topByLane(companies.map((c) => ({ ...c, id: c.slug })), perLane);
    return LANES.map((l) => {
      const placed = width ? layoutLane(top.get(l.key) ?? [], width) : [];
      return { lane: l, placed, height: laneHeight(placed) };
    });
  }, [companies, perLane, width]);

  return (
    <div className="sw">
      <div className="sw-axis" aria-hidden>
        {AXIS_TICKS.map((t) => (
          <span key={t} style={{ left: `${valueX(t) * 100}%` }}>{tick(t)}</span>
        ))}
      </div>
      <div ref={measure} className="sw-lanes">
        {lanes.map(({ lane, placed, height }) => (
          <section key={lane.key} className="sw-lane">
            <h3 className="sw-lane-name">{lane.label}</h3>
            <div className="sw-track" style={{ height }}>
              {AXIS_TICKS.map((t) => (
                <i key={t} className="sw-grid" style={{ left: `${valueX(t) * 100}%` }} />
              ))}
              {placed.map((p) => (
                <button
                  key={p.item.slug}
                  type="button"
                  className={cn("sw-bubble", picked?.slug === p.item.slug && "is-picked")}
                  style={{ left: p.x - p.size / 2, top: height / 2 + p.y - p.size / 2, width: p.size, height: p.size }}
                  onClick={() => setPicked(p.item)}
                  onMouseEnter={() => setHover(p.item.slug)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(p.item.slug)}
                  onBlur={() => setHover(null)}
                  aria-label={`${p.item.name}, ${money(p.item.valuationM)}`}
                >
                  <CompanyLogo company={p.item} name={p.item.name} size={p.size - 6} />
                </button>
              ))}
              {placed
                .filter((p) => p.item.slug === hover)
                .map((p) => (
                  <span key="tip" className="sw-tip" style={{ left: p.x, top: height / 2 + p.y - p.size / 2 }} aria-hidden>
                    {p.item.name} · {money(p.item.valuationM)}
                  </span>
                ))}
            </div>
          </section>
        ))}
      </div>
      <button type="button" className="sw-more" onClick={() => setPerLane(perLane === 8 ? 16 : 8)}>
        {perLane === 8 ? "Show the top 16 in each space" : "Back to the top 8"}
      </button>

      {picked && (
        <aside className="sw-card" aria-live="polite">
          <button type="button" className="sw-close" onClick={() => setPicked(null)} aria-label="Close">
            <X size={18} />
          </button>
          <header>
            <CompanyLogo company={picked} name={picked.name} size={44} />
            <span>
              <b>{picked.name}</b>
              <span className="mono">
                {money(picked.valuationM)}
                {picked.valuation_as_of ? ` as of ${picked.valuation_as_of.slice(0, 7)}` : ""} · {picked.category}
              </span>
            </span>
          </header>
          {picked.what_they_do && <p>{picked.what_they_do}</p>}
          <Link href={`/companies/${picked.slug}`} className="ls-quiz">
            Full profile <ArrowRight size={16} aria-hidden />
          </Link>
        </aside>
      )}
    </div>
  );
}
