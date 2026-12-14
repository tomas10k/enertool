import { describe, expect, it } from "vitest";
import { computeChanges, valueOnOrBefore } from "@/lib/indicators/changes";
import { formatChangeShort } from "@/lib/indicatorFormat";
import { rangeLabel, rangePosition, yearRange } from "@/lib/indicators/range";
import { availableWindows, windowChange, windowPoints } from "@/lib/indicators/series";
import { gridSnapshot } from "@/lib/indicators/grid";

const s = (pairs: [string, number][]) => pairs.map(([date, value]) => ({ date, value }));

describe("indicator changes", () => {
  const series = s([
    ["2025-11-20", 100],
    ["2026-10-19", 180],
    ["2026-11-13", 190],
    ["2026-11-19", 198],
    ["2026-11-20", 200],
  ]);
  it("computes day, week, month and year percent changes", () => {
    expect(computeChanges(series, "%")).toEqual({ asOf: "2026-11-20", value: 200, d1: 1.01, w1: 5.26, m1: 11.11, y1: 100 });
  });
  it("uses the last observation on or before a weekend or holiday target", () => {
    expect(valueOnOrBefore(series, "2026-11-15")).toEqual({ date: "2026-11-13", value: 190 });
    expect(valueOnOrBefore(series, "2020-01-01")).toBeNull();
  });
  it("returns null for windows without nearby history", () => {
    const short = s([["2026-11-19", 4.1], ["2026-11-20", 4.2]]);
    expect(computeChanges(short, "bp")).toMatchObject({ d1: 10, w1: null, m1: null, y1: null });
  });
  it("measures yields in basis points", () => {
    expect(computeChanges(s([["2026-11-19", 4.25], ["2026-11-20", 4.13]]), "bp")!.d1).toBe(-12);
  });
  it("formats short change labels with a true minus sign", () => {
    expect(formatChangeShort(-1.234, "%")).toBe("−1.2%");
    expect(formatChangeShort(12, "bp")).toBe("+12bp");
    expect(formatChangeShort(null, "%")).toBe("n/a");
  });
});

describe("1Y range", () => {
  it("takes low and high from the trailing year only", () => {
    const r = yearRange(s([["2025-11-01", 1], ["2025-12-01", 10], ["2026-06-01", 30], ["2026-11-20", 28]]));
    expect(r).toEqual({ low: 10, high: 30, position: 0.9 });
  });
  it("labels the top and bottom 15% of the range", () => {
    expect(rangeLabel(0.9)).toBe("Near 1Y high");
    expect(rangeLabel(0.1)).toBe("Near 1Y low");
    expect(rangeLabel(0.5)).toBeNull();
    expect(rangePosition(5, 5, 5)).toBeNull();
  });
});

describe("chart windows", () => {
  const daily = [
    { t: "2025-11-19", v: 90 },
    { t: "2026-10-17", v: 95 },
    { t: "2026-11-12", v: 98 },
    { t: "2026-11-13", v: 99 },
    { t: "2026-11-20", v: 100 },
  ];
  it("starts each window at its baseline observation", () => {
    expect(windowPoints("1W", daily, []).map((p) => p.t)).toEqual(["2026-11-13", "2026-11-20"]);
    expect(windowPoints("1M", daily, [])[0]!.t).toBe("2026-10-17");
    expect(windowPoints("1Y", daily, [])[0]!.t).toBe("2025-11-19");
  });
  it("measures the change across the window", () => {
    expect(windowChange(windowPoints("1W", daily, []), "%")).toBe(1.01);
    expect(windowChange([{ t: "a", v: 4.9 }, { t: "b", v: 5.01 }], "bp")).toBe(11);
  });
  it("offers 1D only with intraday data", () => {
    expect(availableWindows(false)).toEqual(["1W", "1M", "1Y"]);
  });
});

describe("grid snapshot (EIA)", () => {
  const demand = [
    { period: "2026-12-10T04", respondent: "CISO", type: "D", value: "20000" },
    { period: "2026-12-10T18", respondent: "CISO", type: "D", value: "25000" },
  ];
  const fuel = [
    { period: "2026-12-10T04", respondent: "CISO", fueltype: "NG", value: "9000" },
    { period: "2026-12-10T04", respondent: "CISO", fueltype: "SUN", value: "6000" },
    { period: "2026-12-10T04", respondent: "CISO", fueltype: "SNB", value: "1000" },
    { period: "2026-12-10T04", respondent: "CISO", fueltype: "WND", value: "2000" },
    { period: "2026-12-10T04", respondent: "PJM", fueltype: "NUC", value: "30000" },
  ];
  it("uses the latest hour with both load and fuel mix", () => {
    const s = gridSnapshot("CISO", demand, fuel)!;
    expect(s.period).toBe("2026-12-10T04:00:00Z");
    expect(s.load_mw).toBe(20000);
    expect(s.net_load_mw).toBe(11000);
    expect(s.main_source).toBe("Natural gas");
    expect(s.mix.Solar).toBe(7000);
  });
  it("returns null when no hour has both", () => {
    expect(gridSnapshot("PJM", demand, fuel)).toBeNull();
  });
});
