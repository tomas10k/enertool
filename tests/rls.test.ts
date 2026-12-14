import { describe, expect, it } from "vitest";
import { auditRls } from "@/lib/db/rlsAudit";
import { readMigrations } from "@/lib/db/migrations";

const SPEC_TABLES = [
  "sources", "raw_messages", "items", "item_labels", "item_extractions", "runs", "dead_letters",
  "digests", "companies", "grid_entities", "concepts", "reviews", "quiz_attempts", "study_questions",
  "llm_calls", "budgets", "settings",
];

describe("migrations", () => {
  const sql = readMigrations();
  const audit = auditRls(sql);

  it("enable RLS on every public table", () => {
    expect(audit.missingRls).toEqual([]);
  });

  it("create every table named in spec section 10", () => {
    for (const t of SPEC_TABLES) expect(audit.tables).toContain(t);
  });

  it("give user_id to user owned tables", () => {
    const all = sql.join("\n");
    for (const t of ["settings", "budgets", "digests", "reviews", "quiz_attempts"]) {
      const body = all.match(new RegExp(`create table public\\.${t} \\(([\\s\\S]*?)\\n\\);`))?.[1] ?? "";
      expect(body, t).toMatch(/user_id uuid/);
    }
  });

  it("revoke anon access", () => {
    expect(sql.join("\n")).toMatch(/revoke all on all tables in schema public from anon/);
  });
});

describe("auditRls", () => {
  it("flags a table without RLS", () => {
    const res = auditRls(["create table public.a (id int);", "create table public.b (id int);",
      "alter table public.a enable row level security;"]);
    expect(res.missingRls).toEqual(["b"]);
  });

  it("forgets a dropped table and audits it again when recreated", () => {
    expect(auditRls(["create table public.a (id int);", "drop table public.a;"]).tables).toEqual([]);
    const res = auditRls(["create table public.a (id int);", "alter table public.a enable row level security;", "drop table public.a;", "create table public.a (id int);"]);
    expect(res.tables).toEqual(["a"]);
  });

  it("understands loop enabled tables", () => {
    const res = auditRls([
      "create table public.x (id int);",
      "do $$ begin foreach t in array array['x'] loop execute format('alter table public.%I enable row level security', t); end loop; end $$;",
    ]);
    expect(res.missingRls).toEqual([]);
  });
});
