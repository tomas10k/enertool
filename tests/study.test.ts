import { readFileSync } from "node:fs";
import { Rating } from "ts-fsrs";
import { describe, expect, it } from "vitest";
import { parseCsv, parseCsvRecords } from "@/lib/study/csv";
import { questionFromCsv, questionProblems } from "@/lib/study/questions";
import { gradeFor, reviewCard, reviewColumns, reviveCard } from "@/lib/study/schedule";
import { buildPractice, buildSession, shuffleOptions, type QuestionItem, type ReviewState, type StudyItem } from "@/lib/study/session";
import { computeStats, masteryByTopic, prevDay, ptDay } from "@/lib/study/stats";

const q = (id: string, extra: Partial<QuestionItem> = {}): QuestionItem => ({
  type: "question", id, code: id, topic: "grid_history", subtopic: null, difficulty: 2, prompt: `Q ${id}`, answer: "a",
  distractors: ["b", "c", "d"], explanation: null, source: null, variant_group: null, recall_ok: true, origin: "seed",
  news_date: null, ...extra,
});
const review = (id: string, due_at: string, extra: Partial<ReviewState> = {}): ReviewState => ({
  item_type: "question", item_id: id, due_at, stability: 3, state: 2, lapses: 0, ...extra,
});
const NOW = new Date("2026-12-10T16:00:00Z");

describe("study csv", () => {
  it("handles quotes, commas, newlines and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi""\nthen"\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"\nthen']]);
  });

  it("keys records by header", () => {
    expect(parseCsvRecords("code,prompt\nG1,Why?\n")).toEqual([{ code: "G1", prompt: "Why?" }]);
  });
});

describe("study content files", () => {
  const questions = parseCsvRecords(readFileSync("content/study/questions.csv", "utf8"));
  const concepts = parseCsvRecords(readFileSync("content/study/concepts.csv", "utf8"));

  it("parses every question and keeps codes unique", () => {
    const rows = questions.map(questionFromCsv);
    expect(rows.length).toBeGreaterThan(50);
    expect(new Set(rows.map((r) => r.code)).size).toBe(rows.length);
  });

  it("keeps every question fair and in house style", () => {
    const bad = questions.map(questionFromCsv).flatMap((r) => questionProblems(r).map((p) => `${r.code}: ${p}`));
    expect(bad).toEqual([]);
  });

  it("does not make the longest option a giveaway", () => {
    const rows = questions.map(questionFromCsv);
    const longest = rows.filter((r) => r.answer.length > Math.max(...r.distractors.map((d) => d.length))).length;
    expect(longest / rows.length).toBeLessThan(0.35);
  });

  it("has concepts with names, summaries and unique slugs", () => {
    expect(concepts.length).toBeGreaterThan(20);
    expect(new Set(concepts.map((c) => c.slug)).size).toBe(concepts.length);
    for (const c of concepts) expect(c.name && c.summary, c.slug).toBeTruthy();
  });
});

describe("questionProblems", () => {
  it("flags duplicates, long answers and dashes", () => {
    const p = questionProblems({ prompt: "A long-duration test?", answer: "a very long answer indeed here", distractors: ["b", "b", "c"], explanation: null });
    expect(p.join(" ")).toMatch(/differ/);
    expect(p.join(" ")).toMatch(/longer/);
    expect(p.join(" ")).toMatch(/long-duration/);
  });
});

describe("schedule", () => {
  it("maps answers to grades", () => {
    expect(gradeFor(false, "knew")).toBe(Rating.Again);
    expect(gradeFor(true, "unsure")).toBe(Rating.Hard);
    expect(gradeFor(true, "knew")).toBe(Rating.Good);
    expect(gradeFor(true, null)).toBe(Rating.Hard);
  });

  it("pushes a known card out further than an unsure one, and survives a JSON round trip", async () => {
    const good = await reviewCard(null, Rating.Good, NOW, false);
    const hard = await reviewCard(null, Rating.Hard, NOW, false);
    expect(good.dueAt.getTime()).toBeGreaterThan(hard.dueAt.getTime());
    const stored = reviewColumns(good);
    const again = await reviewCard(stored.card, Rating.Again, reviveCard(stored.card).dueAt, false);
    expect(again.lapses).toBe(1);
    expect(again.dueAt.getTime()).toBeLessThan(good.dueAt.getTime() + 2 * 86_400_000);
  });
});

describe("buildSession", () => {
  const items: StudyItem[] = [q("a"), q("b"), q("c"), q("d"), q("e"), q("f"), q("g")];

  it("puts due cards first, oldest first, then new cards up to the daily cap", () => {
    const reviews = [review("b", "2026-12-09T00:00:00Z"), review("a", "2026-12-08T00:00:00Z"), review("c", "2026-12-20T00:00:00Z")];
    const s = buildSession({ items, reviews, now: NOW, today: "2026-12-10", rules: { newPerDay: 2 } });
    expect(s.map((c) => c.item.id)).toEqual(["a", "b", "d", "e"]);
    expect(s.map((c) => c.isNew)).toEqual([false, false, true, true]);
  });

  it("counts new cards already introduced today", () => {
    const s = buildSession({ items, reviews: [], now: NOW, today: "2026-12-10", newIntroducedToday: 4, rules: { newPerDay: 5 } });
    expect(s).toHaveLength(1);
  });

  it("never shows two versions of one fact in a sitting", () => {
    const grouped = [q("a", { variant_group: "x" }), q("b", { variant_group: "x" }), q("c")];
    const s = buildSession({ items: grouped, reviews: [], now: NOW, today: "2026-12-10" });
    expect(s.map((c) => c.item.id)).toEqual(["a", "c"]);
  });

  it("adds today's news questions before new seed cards, beyond the new card cap", () => {
    const withNews = [...items, q("n1", { origin: "news", news_date: "2026-12-10" }), q("old", { origin: "news", news_date: "2026-12-01" })];
    const s = buildSession({ items: withNews, reviews: [], now: NOW, today: "2026-12-10", rules: { newPerDay: 1 } });
    expect(s.map((c) => c.item.id)).toEqual(["n1", "a"]);
  });

  it("switches stable recall friendly questions to recall mode; concepts are always recall", () => {
    const concept: StudyItem = { type: "concept", id: "k", topic: "grid", name: "FERC", summary: "x", memory_hook: null, examples: null, source: null };
    const reviews = [
      review("a", "2026-12-01T00:00:00Z", { stability: 12 }),
      review("b", "2026-12-01T00:00:00Z", { stability: 3 }),
    ];
    const s = buildSession({ items: [q("a"), q("b"), q("c", { recall_ok: false }), concept], reviews, now: NOW, today: "2026-12-10" });
    expect(Object.fromEntries(s.map((c) => [c.item.id, c.mode]))).toEqual({ a: "recall", b: "choice", c: "choice", k: "recall" });
  });

  it("ignores reviews of retired items", () => {
    const s = buildSession({ items: [q("a")], reviews: [review("gone", "2026-12-01T00:00:00Z")], now: NOW, today: "2026-12-10" });
    expect(s.map((c) => c.item.id)).toEqual(["a"]);
  });
});

describe("practice and options", () => {
  it("builds a practice set without repeated variant groups", () => {
    const items = [q("a", { variant_group: "x" }), q("b", { variant_group: "x" }), q("c"), q("d")];
    const s = buildPractice(items, 10, () => 0.3);
    expect(s).toHaveLength(3);
  });

  it("shuffles options and tracks the answer", () => {
    const { options, correctIndex } = shuffleOptions("right", ["w1", "w2", "w3"], () => 0.1);
    expect(options).toHaveLength(4);
    expect(options[correctIndex]).toBe("right");
  });
});

describe("stats", () => {
  it("buckets by Pacific day across DST and counts a streak with yesterday's grace", () => {
    expect(ptDay(new Date("2026-11-01T08:30:00Z"))).toBe("2026-11-01");
    expect(prevDay("2026-03-01")).toBe("2026-02-28");
    const at = (d: string) => ({ answered_at: d, is_correct: true });
    const stats = computeStats([at("2026-12-09T18:00:00Z"), at("2026-12-08T18:00:00Z"), at("2026-12-06T18:00:00Z")], NOW);
    expect(stats.streak).toBe(2);
    expect(stats.playedToday).toBe(false);
    expect(stats.correctWeek).toBe(3);
  });

  it("counts mastery per topic", () => {
    const m = masteryByTopic(
      [{ key: "q:a", topic: "t" }, { key: "q:b", topic: "t" }, { key: "q:c", topic: "u" }],
      new Map([["q:a", { stability: 9, state: 2 }], ["q:b", { stability: 2, state: 1 }]]),
    );
    expect(m).toEqual([{ topic: "t", total: 2, seen: 2, mastered: 1 }, { topic: "u", total: 1, seen: 0, mastered: 0 }]);
  });
});
