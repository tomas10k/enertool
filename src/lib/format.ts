/** "2026-11-21" -> "Saturday, November 21, 2026" (date only, no timezone shift). */
export function formatDate(ymd: string, style: "long" | "short" = "long"): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  return dt.toLocaleDateString("en-US", {
    timeZone: "UTC",
    ...(style === "long"
      ? { weekday: "long", month: "long", day: "numeric", year: "numeric" }
      : { month: "short", day: "numeric", year: "numeric" }),
  });
}

/** 125000000 -> "$125M", 2400000000 -> "$2.4B", null -> "Undisclosed". */
export function formatUsd(amount: number | null): string {
  if (amount === null || amount === undefined) return "Undisclosed";
  const fmt = (n: number, unit: string) => `$${Number(n.toFixed(1)).toString()}${unit}`;
  if (amount >= 1e9) return fmt(amount / 1e9, "B");
  if (amount >= 1e6) return fmt(amount / 1e6, "M");
  if (amount >= 1e3) return fmt(amount / 1e3, "K");
  return `$${amount}`;
}

/** Display host for a website URL: "https://www.formenergy.com/x" -> "formenergy.com". */
export function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Digest Markdown as plain text for previews: drops bold markers and section tags ("**{macro}…**"), keeps link text. */
export function plainText(md: string): string {
  return md
    .replace(/\*\*\{[a-z_]+\}/g, "")
    .replace(/\*\*/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
