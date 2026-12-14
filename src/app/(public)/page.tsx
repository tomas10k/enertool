import { IndicatorCard } from "@/components/public/indicators/IndicatorCard";
import { PowerCard } from "@/components/public/indicators/PowerCard";
import { getGridOverview, getIndicators, getIndicatorSeries } from "@/lib/public/settings";

// Home: market cards and the power table straight on the photograph (no hero, no
// sheet). Each card flips to a chart; the series ship with the page, so a flip
// needs no request.
export default async function HomePage() {
  const [indicators, series, grid] = await Promise.all([getIndicators(), getIndicatorSeries(), getGridOverview()]);
  const markets = indicators.filter((i) => i.panel !== "power");
  const hubs = indicators.filter((i) => i.panel === "power");
  const pick = (m: Record<string, { t: string; v: number }[]>) => Object.fromEntries(hubs.map((h) => [h.slug, m[h.slug] ?? []]));

  return (
    <section className="home-indicators-wrap" aria-label="Market indicators">
      <div className="indicators-grid">
        {markets.map((ind) => (
          <IndicatorCard key={ind.slug} ind={ind} daily={series.daily[ind.slug] ?? []} intraday={series.intraday[ind.slug] ?? []} />
        ))}
        {hubs.length > 0 && <PowerCard hubs={hubs} grid={grid} daily={pick(series.daily)} intraday={pick(series.intraday)} />}
      </div>
    </section>
  );
}
