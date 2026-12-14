import { describe, expect, it } from "vitest";
import { assignSlugs, cleanCompanyName, usState, valuationBand } from "@/lib/companies/importClean";

describe("PitchBook import cleaning", () => {
  it("strips PitchBook disambiguators", () => {
    expect(cleanCompanyName("Torus (Energy Storage)")).toEqual({ name: "Torus", qualifier: "Energy Storage" });
    expect(cleanCompanyName("Last Energy (United States)").name).toBe("Last Energy");
    expect(cleanCompanyName("1KOMMA5°")).toEqual({ name: "1KOMMA5°", qualifier: null });
  });
  it("gives duplicate clean names distinct slugs", () => {
    const rows = [
      { name: "Fuse Energy", valuationUsdM: 5000, industry: null, hq: "London, United Kingdom", country: "United Kingdom" },
      { name: "Fuse (Alternative Energy Equipment)", valuationUsdM: 408, industry: null, hq: "San Leandro, CA", country: "United States" },
      { name: "Field", valuationUsdM: 118, industry: null, hq: "London, United Kingdom", country: "United Kingdom" },
    ];
    expect(assignSlugs(rows, new Set(["field"]))).toEqual(["fuse-energy", "fuse", "field-london"]);
  });
  it("parses US states and valuation bands", () => {
    expect(usState("Austin, TX")).toBe("TX");
    expect(usState("Berlin, Germany")).toBeNull();
    expect(valuationBand(15500)).toBe("Over $5B");
    expect(valuationBand(347)).toBe("$250M to $1B");
    expect(valuationBand(null)).toBe("Unknown");
  });
});

describe("description checks", async () => {
  const { checkCard, dashViolations, removeDashes, META_TALK } = await import("@/lib/companies/describe");
  const base = { website: "https://example.com", category: "fusion" as const, identity_confidence: "high" as const, identity_note: "" };
  const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
  it("flags research talk leaking into public text", () => {
    expect(META_TALK.test("This tradeoff is the researcher's own inference rather than a sourced claim.")).toBe(true);
    expect(META_TALK.test("The notes are general background rather than verified sources.")).toBe(true);
    expect(META_TALK.test("It sells batteries to utilities in Texas.")).toBe(false);
    expect(META_TALK.test("It balances renewable energy sources on the grid.")).toBe(false);
  });
  it("finds hyphens outside allowed names and fixes them", () => {
    expect(dashViolations("A long-duration battery from Rolls-Royce", ["Rolls-Royce"])).toEqual(["long-duration"]);
    expect(dashViolations("ABB buys Ziehl-Abegg, an AI-driven fan maker", [])).toEqual(["AI-driven"]);
    expect(removeDashes("A long-duration battery — from Rolls-Royce", ["Rolls-Royce"])).toBe("A long duration battery, from Rolls-Royce");
  });
  it("checks word counts and URLs", () => {
    expect(checkCard({ ...base, what_they_do: words(40), how_it_works: words(90) }, [])).toEqual([]);
    expect(checkCard({ ...base, website: "example.com", what_they_do: words(5), how_it_works: words(90) }, []).length).toBe(2);
  });
});

describe("company table", async () => {
  const { filterCompanies, sortCompanies, formatValuationM, EMPTY_FILTERS } = await import("@/lib/companies/table");
  const row = (name: string, over: Partial<import("@/lib/companies/table").TableCompany> = {}) => ({
    slug: name.toLowerCase(), name, website: null, logo_path: null, category: "fusion", what_they_do: null, pitchbook_industry: null,
    hq_location: null, country: null, valuation_usd_m: null, last_round_type: null, last_round_date: null, last_round_amount_usd: null, ...over,
  });
  const rows = [
    row("Helion", { hq_location: "Everett, WA", country: "United States", valuation_usd_m: 15500 }),
    row("Trench", { hq_location: "Berlin, Germany", country: "Germany", valuation_usd_m: 9000, category: "grid hardware" }),
    row("Tiny", { hq_location: "Austin, TX", country: "United States", valuation_usd_m: 120, last_round_type: "Series A", last_round_date: "2026-10-01" }),
    row("Mystery"),
  ];
  it("filters by country, US state, band, category and known round", () => {
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, country: "United States" }).map((r) => r.name)).toEqual(["Helion", "Tiny"]);
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, state: "TX" }).map((r) => r.name)).toEqual(["Tiny"]);
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, band: "Over $5B" }).map((r) => r.name)).toEqual(["Helion", "Trench"]);
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, category: "grid hardware" }).map((r) => r.name)).toEqual(["Trench"]);
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, hasRound: true }).map((r) => r.name)).toEqual(["Tiny"]);
    expect(filterCompanies(rows, { ...EMPTY_FILTERS, q: "hel" }).map((r) => r.name)).toEqual(["Helion"]);
  });
  it("sorts both ways with empty values last", () => {
    expect(sortCompanies(rows, "valuation_usd_m", "desc").map((r) => r.name)).toEqual(["Helion", "Trench", "Tiny", "Mystery"]);
    expect(sortCompanies(rows, "valuation_usd_m", "asc").map((r) => r.name)).toEqual(["Tiny", "Trench", "Helion", "Mystery"]);
  });
  it("formats valuations", () => {
    expect(formatValuationM(15500)).toBe("$15.5B");
    expect(formatValuationM(347.2)).toBe("$347M");
    expect(formatValuationM(null)).toBe("");
  });
});
