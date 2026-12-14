// Pure helpers for the Admin Health tab.

const PT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });

export function ptDate(iso: string): string {
  return PT.format(new Date(iso));
}

/** Last n PT dates ending today, oldest first. */
export function lastPtDates(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => ptDate(new Date(now.getTime() - (n - 1 - i) * 86400000).toISOString()));
}

/** The Health tab's time window: the last 7 PT dates and an ISO cutoff a day before them. */
export function healthWindow(now = new Date()): { days: string[]; since: string } {
  return { days: lastPtDates(7, now), since: new Date(now.getTime() - 8 * 86400000).toISOString() };
}

export interface SourceDayCounts {
  sourceId: string;
  byDay: Record<string, number>;
  total: number;
  /** Spec: flag a source that returned zero items for the last 3 days. */
  silent3Days: boolean;
}

export function countBySourceDay(items: { source_id: string | null; created_at: string }[], sourceIds: string[], days: string[]): SourceDayCounts[] {
  const map = new Map(sourceIds.map((id) => [id, Object.fromEntries(days.map((d) => [d, 0])) as Record<string, number>]));
  for (const it of items) {
    if (!it.source_id) continue;
    const day = ptDate(it.created_at);
    const row = map.get(it.source_id);
    if (row && day in row) row[day]!++;
  }
  const last3 = days.slice(-3);
  return sourceIds.map((id) => {
    const byDay = map.get(id)!;
    return {
      sourceId: id,
      byDay,
      total: Object.values(byDay).reduce((a, b) => a + b, 0),
      silent3Days: last3.every((d) => (byDay[d] ?? 0) === 0),
    };
  });
}

export function durationLabel(start: string, end: string | null): string {
  if (!end) return "running";
  const s = Math.round((Date.parse(end) - Date.parse(start)) / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
