import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dashViolations } from "@/lib/companies/describe";
import { parseCsvRecords } from "@/lib/study/csv";
import { HISTORY, BRIGHT_LINE, ROAD } from "@/lib/study/learn/grid";
import { CHECK_IN, MODELS } from "@/lib/study/learn/gridModels";
import { BIG_PLAYERS, TODAY_LANES, VALVE, type LearnFact } from "@/lib/study/learn/gridPlayers";
import { briefLinks, validateProposals, type Proposal } from "@/lib/study/learn/factCheck";
import { HOW } from "@/lib/study/learn/storageTechs";
import { isQuizTopic, learnHref, topicMatches } from "@/lib/study/learn/links";
import { fitsJob, JOBS, ladderX, TECHS } from "@/lib/study/learn/storage";
import { AXIS_MAX, AXIS_MIN, laneHeight, laneOf, LANES, layoutLane, topByLane, valueX } from "@/lib/study/learn/swarm";

describe("swarm layout", () => {
  it("maps valuation to a 0 to 1 log position, clamped", () => {
    expect(valueX(AXIS_MIN)).toBe(0);
    expect(valueX(AXIS_MAX)).toBeCloseTo(1);
    expect(valueX(1)).toBe(0);
    expect(valueX(1e9)).toBe(1);
    expect(valueX(1000)).toBeGreaterThan(valueX(100));
  });

  it("never overlaps bubbles in a lane, even with equal valuations", () => {
    const items = Array.from({ length: 16 }, (_, i) => ({ id: `c${i}`, valuationM: i < 6 ? 1000 : 100 + i * 37 }));
    const placed = layoutLane(items, 360);
    for (let a = 0; a < placed.length; a++)
      for (let b = a + 1; b < placed.length; b++) {
        const p = placed[a]!, q = placed[b]!;
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual((p.size + q.size) / 2);
      }
    expect(placed.every((p) => p.x - p.size / 2 >= 0 && p.x + p.size / 2 <= 360)).toBe(true);
    expect(laneHeight(placed)).toBeGreaterThanOrEqual(Math.max(...placed.map((p) => Math.abs(p.y) * 2 + p.size)));
  });

  it("puts every company category in one lane, except other", () => {
    expect(laneOf("fusion")?.key).toBe("fusion");
    expect(laneOf("thermal storage")?.key).toBe("storage");
    expect(laneOf("other")).toBeNull();
    const all = LANES.flatMap((l) => l.categories);
    expect(new Set(all).size).toBe(all.length);
  });

  it("keeps the top n by valuation per lane", () => {
    const rows = [
      { category: "fusion", valuationM: 10 },
      { category: "fusion", valuationM: 300 },
      { category: "fusion", valuationM: 200 },
      { category: "other", valuationM: 9999 },
    ];
    const top = topByLane(rows, 2);
    expect(top.get("fusion")!.map((r) => r.valuationM)).toEqual([300, 200]);
    expect([...top.values()].flat()).toHaveLength(2);
  });
});

describe("storage ladder", () => {
  const fits = (key: string) => TECHS.filter((t) => fitsJob(t, JOBS.find((j) => j.key === key)!)).map((t) => t.slug);

  it("answers the jobs the quiz asks about", () => {
    expect(fits("peak")).toEqual(["lithium_ion_lfp"]); // B012: bankable, 4 hours
    expect(fits("multiday")).toEqual(["iron_air"]); // B013
    expect(fits("heat")).toEqual(["thermal_storage_heat_out"]); // B015
    expect(fits("overnight")).toContain("vanadium_flow");
  });

  it("has a concept card for every technology", () => {
    const slugs = new Set(parseCsvRecords(readFileSync("content/study/concepts.csv", "utf8")).map((r) => r.slug));
    for (const t of TECHS) expect(slugs, t.slug).toContain(t.slug);
  });

  it("orders positions on the log scale", () => {
    expect(ladderX(1)).toBe(0);
    expect(ladderX(4)).toBeLessThan(ladderX(10));
    for (const t of TECHS) expect(t.hours[0]).toBeLessThanOrEqual(t.hours[1]);
  });
});

describe("learn links", () => {
  it("sends every seed question topic to a Learn section", () => {
    const rows = parseCsvRecords(readFileSync("content/study/questions.csv", "utf8"));
    for (const r of rows) expect(learnHref(r.topic!, r.subtopic), r.code).toMatch(/^\/study\/(grid|storage)#/);
    expect(learnHref("news")).toBeNull();
    expect(learnHref("storage", "Units")).toBe("/study/storage#units");
    expect(learnHref("grid_players", "Companies")).toBe("/study/grid#owners");
  });

  it("filters quiz topics", () => {
    expect(isQuizTopic("grid")).toBe(true);
    expect(isQuizTopic("anything")).toBe(false);
    expect(topicMatches("grid", "grid_models")).toBe(true);
    expect(topicMatches("grid", "grid")).toBe(true);
    expect(topicMatches("grid", "storage")).toBe(false);
    expect(topicMatches("grid_models", "grid_history")).toBe(false);
  });
});

describe("learn copy", () => {
  it("has no hyphens or dashes", () => {
    const text = JSON.stringify([HISTORY, BRIGHT_LINE, ROAD, MODELS, CHECK_IN, BIG_PLAYERS.map((p) => [p.name, p.kind, p.regions]), TODAY_LANES, VALVE, TECHS, JOBS, Object.values(HOW).map((h) => [h.charge, h.store, h.discharge, h.bestFor, h.catch])]);
    expect(dashViolations(text, [])).toEqual([]);
  });

  it("answers every check in cell", () => {
    for (const m of MODELS) expect(CHECK_IN.answers[m.key]).toHaveLength(CHECK_IN.questions.length);
  });
});

describe("learn sources and storage cards", () => {
  it("cites sources on every history step and every technology", () => {
    for (const step of HISTORY) {
      expect(step.facts.length).toBeGreaterThanOrEqual(3);
      expect(step.sources.length).toBeGreaterThan(0);
    }
    for (const t of TECHS) {
      const how = HOW[t.slug];
      expect(how, t.slug).toBeDefined();
      expect(how!.sources.length).toBeGreaterThan(0);
      expect(how!.makers.length).toBeGreaterThan(0);
    }
  });

  it("links only to https pages", () => {
    const urls = [...HISTORY.flatMap((s) => s.sources), ...Object.values(HOW).flatMap((h) => h.sources)].map((s) => s.url).filter(Boolean);
    for (const u of urls) expect(u).toMatch(/^https:\/\//);
  });
});

describe("weekly fact check", () => {
  const fact: LearnFact = { id: "f1", lane: "law", sort_order: 1, when_label: "Dec 2026", who: "BAAJA", what: "Awaiting signature", source_label: null, source_url: null, checked_at: null };
  const brief = "Trump signed it [NYT](https://nytimes.com/a) and more [Canary](https://canarymedia.com/b).";
  const links = briefLinks(brief);
  const base: Proposal = { replaces_id: "f1", lane: "law", when_label: "Dec 2026", who: "BAAJA", what: "Signed into law.", source_label: "NYT", source_url: "https://nytimes.com/a", reason: "It was signed." };

  it("reads the links in a brief", () => {
    expect([...links]).toEqual(["https://nytimes.com/a", "https://canarymedia.com/b"]);
  });

  it("keeps a valid update and trims the final period", () => {
    const { kept, dropped } = validateProposals([base], [fact], links, new Set());
    expect(dropped).toEqual([]);
    expect(kept[0]!.what).toBe("Signed into law");
  });

  it("drops unknown ids, invented sources and repeats of a waiting proposal", () => {
    const { kept, dropped } = validateProposals(
      [{ ...base, replaces_id: "nope" }, { ...base, source_url: "https://made.up/x" }, base],
      [fact],
      links,
      new Set(["f1"]),
    );
    expect(kept).toEqual([]);
    expect(dropped).toHaveLength(3);
  });

  it("accepts a new fact and strips dashes", () => {
    const { kept } = validateProposals([{ ...base, replaces_id: null, lane: "pay", what: "Large-load tariff approved" }], [fact], links, new Set());
    expect(kept[0]!.what).toBe("Large load tariff approved");
  });
});
