import { describe, expect, it } from "vitest";
import { jobEnvSchema, parseEnv, serverEnvSchema } from "@/config/env.schema";
import { MODELS, costUsd } from "@/config/models";
import { DEFAULT_WORD_BUDGETS, DIGEST_SECTIONS, DEFAULT_READER_PROFILE, readerProfileSchema } from "@/config/readerProfile";
import { isAllowedEmail } from "@/lib/auth/allowlist";

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_xxxxxxxxxxxxxxxxxxxx",
  ALLOWED_EMAIL: "owner@example.com",
};

describe("env", () => {
  it("parses a valid server env and defaults the site URL", () => {
    const env = parseEnv(serverEnvSchema, valid);
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("names missing keys without printing values", () => {
    const secret = "sb_secret_should_never_appear_in_errors";
    const run = () => parseEnv(jobEnvSchema, { ...valid, ALLOWED_EMAIL: "not-an-email", X: secret });
    expect(run).toThrow(/ALLOWED_EMAIL, SUPABASE_SECRET_KEY/);
    expect(run).not.toThrow(new RegExp(secret));
  });
});

describe("allowlist", () => {
  it("matches case and whitespace insensitively", () => {
    expect(isAllowedEmail("  Owner@Example.com ", "owner@example.com")).toBe(true);
  });
  it("rejects other and empty emails", () => {
    expect(isAllowedEmail("intruder@example.com", "owner@example.com")).toBe(false);
    expect(isAllowedEmail(null, "owner@example.com")).toBe(false);
    expect(isAllowedEmail("", "owner@example.com")).toBe(false);
  });
});

describe("models and cost math", () => {
  it("pins versioned model IDs, never aliases", () => {
    for (const m of Object.values(MODELS)) expect(m.id).not.toMatch(/latest|preview/);
  });
  it("prices a Sonnet call with cache reads", () => {
    const usd = costUsd(MODELS.write, { inputTokens: 10_000, outputTokens: 2_000, cacheReadTokens: 50_000 });
    expect(usd).toBeCloseTo(0.02 + 0.02 + 0.005, 6);
  });
  it("charges Jev for input only", () => {
    expect(costUsd(MODELS.sort, { inputTokens: 1_000_000, outputTokens: 999 })).toBeCloseTo(0.042, 6);
  });
});

describe("reader profile defaults", () => {
  it("validate against the schema", () => {
    expect(readerProfileSchema.safeParse(DEFAULT_READER_PROFILE).success).toBe(true);
  });
  it("keep sections in spec order with a ~1,500 word total", () => {
    expect(DIGEST_SECTIONS.map((s) => s.key)[0]).toBe("today");
    const total = Object.values(DEFAULT_WORD_BUDGETS).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(1200);
    expect(total).toBeLessThanOrEqual(1800);
  });
  it("contain no hyphens or em dashes in generated copy defaults", () => {
    const text = JSON.stringify(DEFAULT_READER_PROFILE);
    expect(text).not.toMatch(/[—–]/);
    expect(text.replace(/"[^"]*Never use hyphens[^"]*"/, "")).not.toMatch(/\w-\w/);
  });
});
