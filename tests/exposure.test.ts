import { describe, expect, it } from "vitest";
import { anonExposure } from "@/lib/db/anonExposure";
import { readMigrations } from "@/lib/db/migrations";
import { safeNext } from "@/lib/auth/safeNext";

// The ONLY data anonymous visitors may read. Changing this list is a privacy decision.
const EXPECTED_ANON_COLUMNS: Record<string, string[]> = {
  companies: ["category", "country", "created_at", "how_it_works", "hq_location", "id", "last_round_amount_usd", "last_round_date", "last_round_type", "logo_path", "name", "pitchbook_industry", "pitchbook_name", "slug", "status", "total_raised_usd", "updated_at", "valuation_as_of", "valuation_source", "valuation_usd_m", "website", "what_they_do"],
  site_settings: ["backgrounds", "id", "palette", "updated_at"],
  indicators: ["as_of", "change_1m", "change_1w", "change_1y", "change_unit", "change_value", "code", "decimals", "explainer", "high_1y", "is_estimate", "label", "low_1y", "panel", "region", "slug", "sort_order", "unit", "value", "value_prefix", "visible"],
  indicator_values: ["obs_date", "slug", "value"],
  indicator_intraday: ["slug", "ts", "value"],
  grid_overview: ["hub_slug", "iso", "label", "load_mw", "main_source", "mix", "net_load_mw", "period", "sort_order"],
  digests: ["content", "digest_date", "id", "kind", "markdown", "published_at", "word_count"],
  sources: ["default_region", "enabled", "homepage", "id", "is_podcast", "kind", "language", "name", "slug"],
  study_questions: ["answer", "code", "difficulty", "distractors", "expires_on", "explanation", "id", "layer", "mode", "news_date", "origin", "prompt", "recall_ok", "source", "subtopic", "topic", "variant_group"],
  concepts: ["examples", "id", "memory_hook", "name", "slug", "source", "summary", "topic"],
  learn_facts: ["checked_at", "id", "lane", "sort_order", "source_label", "source_url", "what", "when_label", "who"],
  deals: ["amount_usd", "announced_on", "buyer", "company", "company_id", "created_at", "deal_type", "hidden", "id", "investors", "kind", "mw", "round", "sector", "source_name", "source_url", "technology", "term_years"],
};

describe("anon exposure matrix", () => {
  const exposure = anonExposure(readMigrations());

  it("grants anon exactly the expected columns", () => {
    expect(exposure.columns).toEqual(EXPECTED_ANON_COLUMNS);
  });

  it("never grants anon a whole table", () => {
    expect(exposure.wholeTableGrants).toEqual([]);
  });

  it("gives anon only select policies, one per exposed table", () => {
    expect(Object.keys(exposure.policies).sort()).toEqual(Object.keys(EXPECTED_ANON_COLUMNS).sort());
    for (const cmds of Object.values(exposure.policies)) expect(cmds).toEqual(["select"]);
  });

  it("keeps private fields private", () => {
    expect(exposure.columns.digests).not.toContain("user_id");
    expect(exposure.columns.digests).not.toContain("check_report");
    expect(exposure.columns.sources).not.toContain("url");
    expect(exposure.columns.sources).not.toContain("sender_match");
    expect(exposure.columns.companies).not.toContain("source_item_id");
    expect(exposure.columns.companies).not.toContain("identity_flag");
    expect(exposure.columns.companies).not.toContain("description_status");
    expect(exposure.columns.study_questions).not.toContain("flagged_at");
    expect(exposure.columns.study_questions).not.toContain("status");
    expect(exposure.columns.learn_facts).not.toContain("status");
    expect(exposure.columns.learn_facts).not.toContain("reason");
    expect(exposure.columns.reviews).toBeUndefined();
    expect(exposure.columns.quiz_attempts).toBeUndefined();
  });
});

describe("safeNext", () => {
  it("allows internal admin paths", () => {
    expect(safeNext("/admin/companies?status=proposed")).toBe("/admin/companies?status=proposed");
  });
  it.each(["https://evil.example/admin", "//evil.example", "/admin\\@evil", "/news", "", null, "/admin/../../x"])(
    "falls back for %s",
    (value) => {
      const out = safeNext(value);
      expect(out.startsWith("/admin")).toBe(true);
      expect(out).not.toMatch(/evil/);
    },
  );
});
