import { describe, expect, it } from "vitest";
import { byStage, costPerDigest, providerSpend, type SpendRow } from "@/lib/admin/spend";
import { coreName, matchCompany } from "@/lib/companies/match";
import { proposalsFromDeals } from "@/lib/companies/propose";
import { dealFromExtraction, dedupeDeals, lastRoundPatch, type DealRow, type Extraction } from "@/lib/deals/fromNews";

const x = (over: Partial<Extraction>): Extraction => ({
  item_id: "i1",
  kind: "funding_round",
  company: "Harbinger",
  amount_usd: 240_000_000,
  round: "Series D",
  investors: ["Capricorn"],
  buyer: null,
  buyer_is_hyperscaler_or_infra: false,
  deal_type: null,
  mw: null,
  term_years: null,
  technology: null,
  sector: "energy",
  ...over,
});
const news = { url: "https://www.wsj.com/a", sourceName: "The Latitude Daily", sourceKind: "email" as const, date: "2026-11-20" };

describe("deals from the news", () => {
  it("publishes growth rounds of $100M or more in energy or tech, credited to the original publisher", () => {
    const d = dealFromExtraction(x({}), news)!;
    expect(d).toMatchObject({ kind: "funding", sector: "energy", company: "Harbinger", source_name: "The Wall Street Journal" });
    expect(dealFromExtraction(x({ amount_usd: 60_000_000 }), news)).toBeNull();
    expect(dealFromExtraction(x({ sector: "other" }), news)).toBeNull();
    expect(dealFromExtraction(x({ company: null }), news)).toBeNull();
    expect(dealFromExtraction(x({ investors: ["Harbinger Ventures"], company: "Harbinger Ventures" }), news)).toBeNull();
  });
  it("publishes energy deals only from hyperscalers and infrastructure developers", () => {
    const google = x({ kind: "energy_deal", company: "Quaise Energy", amount_usd: null, round: null, buyer: "Google", buyer_is_hyperscaler_or_infra: true, deal_type: "backing" });
    expect(dealFromExtraction(google, news)).toMatchObject({ kind: "energy", buyer: "Google", company: "Quaise Energy" });
    expect(dealFromExtraction({ ...google, buyer_is_hyperscaler_or_infra: false }, news)).toBeNull();
    expect(dealFromExtraction({ ...google, deal_type: "partnership" }, news)).toBeNull(); // no MW, money or stake
    expect(dealFromExtraction({ ...google, deal_type: "PPA", mw: 500 }, news)!.mw).toBe(500);
    expect(dealFromExtraction(x({ kind: "other" }), news)).toBeNull(); // acquisitions and the rest
  });
  it("keeps one row per deal across outlets, newsletter first", () => {
    const a = { ...dealFromExtraction(x({}), { ...news, sourceKind: "rss", date: "2026-11-19" })!, item_id: "a" };
    const b = { ...dealFromExtraction(x({ company: "Harbinger Inc.", amount_usd: 240_500_000 }), news)!, item_id: "b" };
    const other = { ...dealFromExtraction(x({ company: "Fervo Energy", amount_usd: 400_000_000 }), news)!, item_id: "c" };
    const kept = dedupeDeals([a, b, other]);
    expect(kept.map((d) => d.item_id).sort()).toEqual(["b", "c"]);
  });
  it("updates a tracked company's last round only when newer", () => {
    const d = dealFromExtraction(x({}), news)!;
    expect(lastRoundPatch({ last_round_date: "2025-01-01" }, d)).toEqual({ last_round_type: "Series D", last_round_date: "2026-11-20", last_round_amount_usd: 240_000_000 });
    expect(lastRoundPatch({ last_round_date: "2026-11-21" }, d)).toBeNull();
  });
});

describe("company matching", () => {
  const tracked = [{ name: "Fervo Energy" }, { name: "Baseload Capital" }, { name: "Base Power" }, { name: "Form Energy, Inc." }];
  it("matches legal suffixes and a trailing generic word, nothing looser", () => {
    expect(coreName("Fervo Energy Inc.")).toBe("fervo");
    expect(matchCompany("Fervo", tracked)?.name).toBe("Fervo Energy");
    expect(matchCompany("Form Energy", tracked)?.name).toBe("Form Energy, Inc.");
    expect(matchCompany("Baseload", tracked)).toBeNull();
    expect(matchCompany("Base Power Company", tracked)?.name).toBe("Base Power");
    expect(matchCompany("Fer", tracked)).toBeNull();
  });
});

describe("proposals", () => {
  const deal = (company: string, sector: "energy" | "tech", amount: number): DealRow => ({
    ...dealFromExtraction(x({ company, sector, amount_usd: amount }), news)!,
    item_id: company,
  });
  it("proposes untracked companies only, energy first, capped", () => {
    const deals = [deal("SpaceX", "tech", 44e9), deal("Harbinger", "energy", 240e6), deal("Fervo", "energy", 400e6), deal("Rejected Co", "energy", 500e6)];
    const known = [{ name: "Fervo Energy" }, { name: "Rejected Co" }]; // any status, so rejected never returns
    const p = proposalsFromDeals(deals, known, 2);
    expect(p.map((x) => x.name)).toEqual(["Harbinger", "SpaceX"]);
    expect(p[0]!.reason).toBe("Series D, $240M, led by Capricorn");
  });
});

describe("spend", () => {
  const rows: SpendRow[] = [
    { day: "2026-11-23", provider: "claude", stage: "write", calls: 2, cost_usd: 0.14 },
    { day: "2026-11-23", provider: "jev", stage: "sort", calls: 300, cost_usd: 0.01 },
    { day: "2026-11-22", provider: "claude", stage: "enrich_research", calls: 200, cost_usd: 6 },
  ];
  it("computes remaining, projection and the alert", () => {
    const [jev, claude] = providerSpend(rows, [{ provider: "claude", credit_loaded_usd: 10, alert_threshold_usd: 5 }], "2026-11-23");
    expect(jev).toMatchObject({ provider: "jev", loaded: 0, alert: false });
    expect(claude!.remaining).toBeCloseTo(3.86, 6);
    expect(claude!.alert).toBe(true);
    expect(claude!.projection30).toBeCloseTo((6.14 / 14) * 30, 6);
  });
  it("averages digest stages per digest day and ranks stages", () => {
    expect(costPerDigest(rows, "2026-11-23")).toBeCloseTo(0.15, 6);
    expect(byStage(rows, "2026-11-23")[0]!.stage).toBe("enrich_research");
  });
});
