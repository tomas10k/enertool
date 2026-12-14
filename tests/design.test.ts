import { describe, expect, it } from "vitest";
import { formatAsOf, formatIndicatorChange, formatIndicatorValue } from "@/lib/indicatorFormat";
import { inkClass, sectorOf } from "@/lib/sector";
import { COMPANY_CATEGORIES } from "@/lib/admin/companySchema";

const base = { value_prefix: "", decimals: 2, value: null, change_value: null, change_unit: "%" as const };

describe("indicator formatting", () => {
  it("formats prices with prefix, separators and decimals", () => {
    expect(formatIndicatorValue({ ...base, value: 5948.7 })).toBe("5,948.70");
    expect(formatIndicatorValue({ ...base, value_prefix: "$", value: 2.861 })).toBe("$2.86");
    expect(formatIndicatorValue({ ...base, decimals: 4, value: 18.25 })).toBe("18.2500");
  });
  it("uses a true minus sign, never a hyphen", () => {
    expect(formatIndicatorValue({ ...base, value_prefix: "$", value: -4.5 })).toBe("−$4.50");
    expect(formatIndicatorChange({ ...base, change_value: -0.91 })).toBe("−0.91%");
    expect(formatIndicatorChange({ ...base, change_value: -0.91 })).not.toContain("-");
  });
  it("formats percent and basis point changes", () => {
    expect(formatIndicatorChange({ ...base, change_value: 0.42 })).toBe("+0.42%");
    expect(formatIndicatorChange({ ...base, change_unit: "bp", change_value: 3.4 })).toBe("+3 bp");
    expect(formatIndicatorChange({ ...base, change_value: 0 })).toBe("0.00%");
  });
  it("returns null for missing data instead of inventing numbers", () => {
    expect(formatIndicatorValue(base)).toBeNull();
    expect(formatIndicatorChange(base)).toBeNull();
    expect(formatAsOf(null)).toBeNull();
  });
  it("formats the as of date without timezone drift", () => {
    expect(formatAsOf("2026-11-20")).toBe("Nov 20");
  });
});

describe("sector inks", () => {
  it("maps every company category to a palette ink", () => {
    for (const c of COMPANY_CATEGORIES) expect(["cleantech", "ai", "grid"]).toContain(sectorOf(c));
    expect(inkClass("data center developer")).toBe("ink-ai");
    expect(inkClass("geothermal")).toBe("ink-cleantech");
    expect(inkClass("unknown")).toBe("ink-grid");
  });
});
