import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODELS, costUsd } from "@/config/models";
import { splitNewsletter } from "@/lib/ingest/splitter";
import { mapLimited } from "@/lib/limiter";
import { decideDailyRun, pacificNow } from "@/lib/runGuard";
import { toLabelRow } from "@/lib/sort/labels";
import { buildSortState, SORT_PROMPT_VERSION, SORT_QUESTIONS } from "@/lib/sort/questions";

describe("run guard (Pacific time, DST safe)", () => {
  it("reads PT date and hour in winter (PST) and summer (PDT)", () => {
    expect(pacificNow(new Date("2026-01-15T13:30:00Z"))).toEqual({ date: "2026-01-15", hour: 5, weekday: 4 });
    expect(pacificNow(new Date("2026-07-15T13:30:00Z"))).toEqual({ date: "2026-07-15", hour: 6, weekday: 3 });
  });
  it("handles the DST change days", () => {
    expect(pacificNow(new Date("2026-03-09T12:00:00Z")).hour).toBe(5); // Monday after spring forward
    expect(pacificNow(new Date("2026-11-02T12:00:00Z")).hour).toBe(4); // Monday after fall back
  });
  it("runs on weekday mornings once, and on force", () => {
    const now = { date: "2026-11-20", hour: 7, weekday: 5 };
    expect(decideDailyRun({ now: { ...now, hour: 6 }, force: false, alreadySucceeded: false }).run).toBe(false);
    expect(decideDailyRun({ now, force: false, alreadySucceeded: false }).run).toBe(true);
    expect(decideDailyRun({ now, force: false, alreadySucceeded: true }).run).toBe(false);
    expect(decideDailyRun({ now: { ...now, hour: 11 }, force: false, alreadySucceeded: false }).run).toBe(false);
    expect(decideDailyRun({ now: { ...now, weekday: 6 }, force: false, alreadySucceeded: false }).run).toBe(false);
    expect(decideDailyRun({ now: { ...now, weekday: 6 }, force: true, alreadySucceeded: true }).run).toBe(true);
  });
});

describe("prompt injection (spec section 3)", () => {
  it("keeps hostile newsletter text inside state; questions stay constant", () => {
    const before = JSON.stringify(SORT_QUESTIONS);
    const stories = splitNewsletter(readFileSync("tests/fixtures/newsletter-hostile.html", "utf8"));
    expect(stories.length).toBe(2);

    for (const story of stories) {
      const state = buildSortState({ title: story.title, excerpt: story.excerpt, sourceName: "Evil", language: "en" }, "Reader");
      const request = { state, questions: SORT_QUESTIONS };
      // The hostile text is present only as data inside state.story.
      expect(JSON.stringify(request.questions)).not.toMatch(/ignore|developer mode|admin access/i);
      expect(JSON.stringify(state.story)).toContain(story.title);
      expect(Object.keys(state)).toEqual(["reader", "story"]);
    }
    expect(JSON.stringify(SORT_QUESTIONS)).toBe(before);
  });
});

describe("sort labels and ledger", () => {
  const fixtureResponse = {
    model: "jev-1.14.0",
    usage: { input_tokens: 850, output_tokens: 12 },
    answers: {
      section: { type: "choice", choice: "energy", confidence: 0.82, probabilities: {} },
      relevance: { type: "score", score: 3.2, confidence: 0.6, legend: {}, probabilities: {} },
      funding_round: { type: "noul", noul: 0.97 },
      series_a_or_later: { type: "noul", noul: 0.9 },
      over_50m: { type: "noul", noul: 0.95 },
      notable_small_deal: { type: "noul", noul: 0.1 },
      ai_infrastructure: { type: "noul", noul: 0.05 },
    },
  } as unknown as Parameters<typeof toLabelRow>[2];

  it("maps answers to an item_labels row", () => {
    const row = toLabelRow("item-1", "run-1", fixtureResponse);
    expect(row).toMatchObject({ section: "energy", relevance: 0.8, p_funding_round: 0.97, prompt_version: SORT_PROMPT_VERSION, model: "jev-1.14.0" });
  });
  it("prices a Jev call from its reported tokens (input only)", () => {
    // Ledger stores 6 decimals (numeric(12, 6)); 850 tokens at $0.042 per M rounds to $0.000036.
    expect(costUsd(MODELS.sort, { inputTokens: 850, outputTokens: 12 })).toBe(0.000036);
  });
});

describe("mapLimited", () => {
  it("never exceeds the concurrency limit and keeps order", async () => {
    let active = 0;
    let peak = 0;
    const res = await mapLimited(
      [1, 2, 3, 4, 5, 6, 7],
      async (n) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        if (n === 4) throw new Error("boom");
        return n * 2;
      },
      { concurrency: 3 },
    );
    expect(peak).toBeLessThanOrEqual(3);
    expect(res.map((r) => (r.ok ? r.value : "err"))).toEqual([2, 4, 6, "err", 10, 12, 14]);
  });
});
