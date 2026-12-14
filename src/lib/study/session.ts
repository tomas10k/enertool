// Builds the day's study session from the content and the owner's review state.
// Order: due cards (oldest first), today's news questions, then a few new cards.
// Pure: the page passes in rows; the tests pin the rules.

export type ItemType = "question" | "concept" | "company";

export interface QuestionItem {
  type: "question";
  id: string;
  code: string;
  topic: string;
  subtopic: string | null;
  difficulty: number | null;
  prompt: string;
  answer: string;
  distractors: string[];
  explanation: string | null;
  source: string | null;
  variant_group: string | null;
  recall_ok: boolean;
  origin: "seed" | "news";
  news_date: string | null;
}

export interface ConceptItem {
  type: "concept";
  id: string;
  slug?: string;
  topic: string;
  name: string;
  summary: string;
  memory_hook: string | null;
  examples: string | null;
  source: string | null;
}

export type StudyItem = QuestionItem | ConceptItem;

export interface ReviewState {
  item_type: ItemType;
  item_id: string;
  due_at: string;
  stability: number;
  state: number;
  lapses: number;
}

export type CardMode = "choice" | "recall";
export interface SessionCard {
  item: StudyItem;
  mode: CardMode;
  isNew: boolean;
}

export interface SessionRules {
  dueCap: number;
  newPerDay: number;
  recallStabilityDays: number;
}

export const SESSION_RULES: Readonly<SessionRules> = {
  dueCap: 20,
  newPerDay: 5,
  /** A question switches from multiple choice to recall once its memory lasts this long. */
  recallStabilityDays: 10,
};

export const itemKey = (type: ItemType, id: string) => `${type}:${id}`;
const groupOf = (item: StudyItem) => (item.type === "question" ? item.variant_group : null);

export function modeFor(item: StudyItem, review: ReviewState | undefined): CardMode {
  if (item.type === "concept") return "recall";
  return item.recall_ok && review && review.stability >= SESSION_RULES.recallStabilityDays ? "recall" : "choice";
}

/** New cards: easiest first, then rotate through topics so one sitting mixes subjects. */
export function orderNew(items: StudyItem[]): StudyItem[] {
  const diff = (i: StudyItem) => (i.type === "question" ? (i.difficulty ?? 2) : 1);
  const code = (i: StudyItem) => (i.type === "question" ? i.code : i.name);
  const sorted = [...items].sort((a, b) => diff(a) - diff(b) || code(a).localeCompare(code(b)));
  const byTopic = new Map<string, StudyItem[]>();
  for (const i of sorted) byTopic.set(i.topic, [...(byTopic.get(i.topic) ?? []), i]);
  const queues = [...byTopic.values()];
  const out: StudyItem[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

export function buildSession(opts: {
  items: StudyItem[];
  reviews: ReviewState[];
  now: Date;
  today: string; // YYYY-MM-DD in Pacific time
  newIntroducedToday?: number;
  rules?: Partial<SessionRules>;
}): SessionCard[] {
  const rules = { ...SESSION_RULES, ...opts.rules };
  const byKey = new Map(opts.reviews.map((r) => [itemKey(r.item_type, r.item_id), r]));
  const usedGroups = new Set<string>();
  const out: SessionCard[] = [];
  const take = (item: StudyItem, isNew: boolean) => {
    const g = groupOf(item);
    if (g && usedGroups.has(g)) return false; // never two versions of one fact in a sitting
    if (g) usedGroups.add(g);
    out.push({ item, mode: modeFor(item, byKey.get(itemKey(item.type, item.id))), isNew });
    return true;
  };

  const live = new Map(opts.items.map((i) => [itemKey(i.type, i.id), i]));
  const due = opts.reviews
    .filter((r) => new Date(r.due_at) <= opts.now && live.has(itemKey(r.item_type, r.item_id)))
    .sort((a, b) => a.due_at.localeCompare(b.due_at));
  let dueTaken = 0;
  for (const r of due) {
    if (dueTaken >= rules.dueCap) break;
    if (take(live.get(itemKey(r.item_type, r.item_id))!, false)) dueTaken++;
  }

  const unseen = opts.items.filter((i) => !byKey.has(itemKey(i.type, i.id)));
  for (const i of unseen) if (i.type === "question" && i.origin === "news" && i.news_date === opts.today) take(i, true);

  let budget = Math.max(0, rules.newPerDay - (opts.newIntroducedToday ?? 0));
  for (const i of orderNew(unseen.filter((i) => !(i.type === "question" && i.origin === "news")))) {
    if (budget <= 0) break;
    if (take(i, true)) budget--;
  }
  return out;
}

/** A signed out visitor: a mixed set of questions, nothing saved. */
export function buildPractice(items: StudyItem[], size: number, rand: () => number = Math.random): SessionCard[] {
  const pool = shuffle(items.filter((i) => i.type === "question"), rand);
  const usedGroups = new Set<string>();
  const out: SessionCard[] = [];
  for (const item of pool) {
    const g = groupOf(item);
    if (g && usedGroups.has(g)) continue;
    if (g) usedGroups.add(g);
    out.push({ item, mode: "choice", isNew: true });
    if (out.length >= size) break;
  }
  return out;
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The four options in random order and where the answer landed. */
export function shuffleOptions(answer: string, distractors: string[], rand: () => number = Math.random) {
  const options = shuffle([answer, ...distractors], rand);
  return { options, correctIndex: options.indexOf(answer) };
}
