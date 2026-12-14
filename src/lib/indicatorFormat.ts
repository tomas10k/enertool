// Display formatting for home indicators. Negative numbers use the true minus
// sign (U+2212), never a hyphen.

const MINUS = "−";

export interface IndicatorNumbers {
  value_prefix: string;
  decimals: number;
  value: number | null;
  change_value: number | null;
  change_unit: "%" | "bp";
}

export function formatIndicatorValue(ind: IndicatorNumbers): string | null {
  if (ind.value === null || ind.value === undefined) return null;
  const n = Number(ind.value);
  const body = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: ind.decimals,
    maximumFractionDigits: ind.decimals,
  });
  return `${n < 0 ? MINUS : ""}${ind.value_prefix}${body}`;
}

export function formatIndicatorChange(ind: IndicatorNumbers): string | null {
  if (ind.change_value === null || ind.change_value === undefined) return null;
  const n = Number(ind.change_value);
  const sign = n > 0 ? "+" : n < 0 ? MINUS : "";
  if (ind.change_unit === "bp") return `${sign}${Math.round(Math.abs(n))} bp`;
  return `${sign}${Math.abs(n).toFixed(2)}%`;
}

/** "2026-11-20" -> "Nov 20". */
export function formatAsOf(ymd: string | null): string | null {
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}

/** Compact change label for the home grid: "+0.4%", "−1.2%", "+12bp", "n/a". */
export function formatChangeShort(n: number | null | undefined, unit: "%" | "bp"): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "n/a";
  const v = Number(n);
  const sign = v > 0 ? "+" : v < 0 ? MINUS : "";
  return unit === "bp" ? `${sign}${Math.round(Math.abs(v))}bp` : `${sign}${Math.abs(v).toFixed(1)}%`;
}
