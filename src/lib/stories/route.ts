// Routing (pure code): what the daily does with an article given Jev's judgments.
// Each threshold is one constant: lower one to see more follow ups, raise it for fewer.

export const THRESHOLDS = {
  /** p(the matched known story) must beat this, and beat "none". */
  match: 0.5,
  /** A decision on a known story becomes a full item. */
  decision: 0.6,
  /** A material new fact on a known story becomes a Still developing line. */
  newFact: 0.6,
  /** Analysis or opinion on a known story at this depth (1 to 5) goes to Worth the read. */
  readDepth: 3.5,
} as const;

/** Days a story stays in the log after it was last seen (today counts as day 1). */
export const LOG_DAYS = 7;

export type PieceType = "news" | "analysis" | "opinion" | "explainer";
export type Route = "new" | "decision" | "developing" | "read" | "repeat";

export interface Judgment {
  /** Index into the known list, or null when it is a new story. */
  matchIndex: number | null;
  pMatch: number;
  pieceType: PieceType;
  /** 1 to 5. */
  depth: number;
  pNewFact: number;
  pDecision: number;
}

/** Jev's match choice probabilities to a known index (null = none or not confident). */
export function pickMatch(probabilities: Record<string, number>, knownCount: number): { index: number | null; p: number } {
  let best: { index: number | null; p: number } = { index: null, p: probabilities.none ?? 0 };
  for (let i = 0; i < knownCount; i++) {
    const p = probabilities[`known_${i + 1}`] ?? 0;
    if (p > best.p) best = { index: i, p };
  }
  if (best.index !== null && best.p < THRESHOLDS.match) return { index: null, p: best.p };
  return best;
}

export function routeFor(j: Judgment): Route {
  if (j.matchIndex === null) return "new";
  if (j.pDecision >= THRESHOLDS.decision) return "decision";
  if ((j.pieceType === "analysis" || j.pieceType === "opinion") && j.depth >= THRESHOLDS.readDepth) return "read";
  if (j.pNewFact >= THRESHOLDS.newFact) return "developing";
  return "repeat";
}

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Stories last seen before this date are deleted (keeps today and the 6 days before). */
export function pruneCutoff(today: string): string {
  return addDays(today, -(LOG_DAYS - 1));
}

/** The reader's running record of a story, capped so prompts stay small (oldest text goes first). */
export function appendRead(summary: string, date: string, text: string, cap = 2000): string {
  const next = `${summary}\n${date}: ${text}`.trim();
  return next.length > cap ? next.slice(next.length - cap) : next;
}

/** Coverage of a story = distinct outlets × distinct days (Sunday ranks each section's stories by it). */
export function storyCoverage(items: { outlet: string | null; digest_date: string }[]): number {
  return new Set(items.map((i) => i.outlet ?? "?")).size * new Set(items.map((i) => i.digest_date)).size;
}
