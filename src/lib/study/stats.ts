// Study progress: streak and counts (ported from the old server/lib/quizStats.js),
// mastery per topic and leeches. Days are Pacific calendar days.

const TZ = "America/Los_Angeles";
const ptFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** A Date to YYYY-MM-DD in Pacific time (per instant, so DST safe). */
export function ptDay(d: Date): string {
  return ptFmt.format(d);
}

/** The calendar day before a YYYY-MM-DD (date only math, no offsets). */
export function prevDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export interface Attempt {
  answered_at: string;
  is_correct: boolean;
}

export interface StudyStats {
  streak: number;
  answeredToday: number;
  correctToday: number;
  correctWeek: number;
  playedToday: boolean;
}

export function computeStats(attempts: Attempt[], now = new Date()): StudyStats {
  const today = ptDay(now);
  const last7 = new Set<string>();
  for (let i = 0, d = today; i < 7; i++, d = prevDay(d)) last7.add(d);

  let answeredToday = 0, correctToday = 0, correctWeek = 0;
  const days = new Set<string>();
  for (const a of attempts) {
    const d = ptDay(new Date(a.answered_at));
    days.add(d);
    if (d === today) answeredToday++;
    if (a.is_correct && d === today) correctToday++;
    if (a.is_correct && last7.has(d)) correctWeek++;
  }

  // Consecutive days played, ending today or (grace) yesterday.
  let streak = 0;
  let day: string | null = days.has(today) ? today : days.has(prevDay(today)) ? prevDay(today) : null;
  while (day && days.has(day)) {
    streak++;
    day = prevDay(day);
  }
  return { streak, answeredToday, correctToday, correctWeek, playedToday: days.has(today) };
}

/** A card counts as mastered once it is in review and its memory lasts a week. */
export const MASTERED_STABILITY_DAYS = 7;
export const LEECH_LAPSES = 4;
const REVIEW_STATE = 2;

export interface TopicMastery {
  topic: string;
  total: number;
  seen: number;
  mastered: number;
}

export function masteryByTopic(
  items: { key: string; topic: string }[],
  reviews: Map<string, { stability: number; state: number }>,
): TopicMastery[] {
  const out = new Map<string, TopicMastery>();
  for (const i of items) {
    const t = out.get(i.topic) ?? { topic: i.topic, total: 0, seen: 0, mastered: 0 };
    t.total++;
    const r = reviews.get(i.key);
    if (r) t.seen++;
    if (r && r.state === REVIEW_STATE && r.stability >= MASTERED_STABILITY_DAYS) t.mastered++;
    out.set(i.topic, t);
  }
  return [...out.values()].sort((a, b) => a.topic.localeCompare(b.topic));
}

export const isLeech = (r: { lapses: number }) => r.lapses >= LEECH_LAPSES;

export const TOPIC_LABELS: Record<string, string> = {
  grid_history: "Grid history",
  grid_models: "Market models",
  grid_scenarios: "500 MW scenarios",
  grid_players: "Players",
  grid_today: "Grid today",
  storage: "Storage",
  grid: "Grid terms",
  news: "From the news",
  companies: "Companies",
};
export const topicLabel = (t: string) => TOPIC_LABELS[t] ?? t;
