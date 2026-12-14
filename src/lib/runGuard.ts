// Daily run guard, ported from the old refreshNews.js + news-refresh.yml idea:
// GitHub cron fires a primary and a backup (often late); the job decides in code
// whether to run, using Pacific time so daylight saving needs no cron edits.

const TZ = "America/Los_Angeles";

export interface PacificNow {
  date: string; // YYYY-MM-DD in PT
  hour: number; // 0 to 23 in PT
  weekday: number; // 0 Sunday ... 6 Saturday
}

export function pacificNow(now = new Date()): PacificNow {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    weekday: weekdays.indexOf(parts.weekday as string),
  };
}

/** Ingest, sort and digest run together: 7:00 to 8:59 PT, so the brief lands about 7:15. */
export const DAILY_WINDOW = { startHour: 7, endHour: 9 } as const;
/** Sunday weekly roundup: 8:00 to 10:59 PT. */
export const WEEKLY_WINDOW = { startHour: 8, endHour: 11 } as const;

export type GuardDecision = { run: true; reason: string } | { run: false; reason: string };

export function decideDailyRun(opts: {
  now: PacificNow;
  force: boolean;
  alreadySucceeded: boolean;
}): GuardDecision {
  const { now, force, alreadySucceeded } = opts;
  if (force) return { run: true, reason: "manual run (force)" };
  if (now.weekday === 0 || now.weekday === 6) return { run: false, reason: "weekend" };
  if (now.hour < DAILY_WINDOW.startHour || now.hour >= DAILY_WINDOW.endHour) {
    return { run: false, reason: `outside the ${DAILY_WINDOW.startHour}:00 to ${DAILY_WINDOW.endHour}:00 PT window (now ${now.hour}:00)` };
  }
  if (alreadySucceeded) return { run: false, reason: `already succeeded for ${now.date}` };
  return { run: true, reason: "scheduled run" };
}

export function decideWeeklyRun(opts: { now: PacificNow; force: boolean; alreadySent: boolean }): GuardDecision {
  const { now, force, alreadySent } = opts;
  if (alreadySent) return { run: false, reason: `weekly already sent for ${now.date}` };
  if (force) return { run: true, reason: "manual run (force)" };
  if (now.weekday !== 0) return { run: false, reason: "not Sunday" };
  if (now.hour < WEEKLY_WINDOW.startHour || now.hour >= WEEKLY_WINDOW.endHour) {
    return { run: false, reason: `outside the ${WEEKLY_WINDOW.startHour}:00 to ${WEEKLY_WINDOW.endHour}:00 PT window (now ${now.hour}:00)` };
  }
  return { run: true, reason: "scheduled run" };
}
