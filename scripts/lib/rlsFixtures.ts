import type { SupabaseClient } from "@supabase/supabase-js";

// One visible and one hidden row per publicly readable table, tagged so cleanup
// only ever deletes its own fixtures.
export const TAG = `rlscheck${Date.now()}`;

export async function seedFixtures(db: SupabaseClient, ownerId: string) {
  const companyBase = { category: "other", what_they_do: "Fixture row for the RLS check.", how_it_works: "Fixture row for the RLS check." };
  const must = (label: string, res: { error: { message: string } | null }) => {
    if (res.error) throw new Error(`seed ${label}: ${res.error.message}`);
  };
  must("companies", await db.from("companies").insert([
    { ...companyBase, slug: `${TAG}-visible`, name: `${TAG} visible`, status: "approved" },
    { ...companyBase, slug: `${TAG}-hidden`, name: `${TAG} hidden`, status: "proposed" },
  ]));
  must("sources", await db.from("sources").insert([
    { slug: `${TAG}-visible`, name: `${TAG} visible`, kind: "rss", url: "https://example.com/feed", enabled: true },
    { slug: `${TAG}-hidden`, name: `${TAG} hidden`, kind: "email", sender_match: "hidden@example.com", enabled: false },
  ]));
  must("digests", await db.from("digests").insert([
    { user_id: ownerId, kind: "daily", digest_date: "1999-01-01", markdown: `${TAG} visible`, published_at: new Date().toISOString() },
    { user_id: ownerId, kind: "daily", digest_date: "1999-01-02", markdown: `${TAG} hidden` },
  ]));
  must("indicators", await db.from("indicators").insert([
    { slug: `${TAG}_visible`, label: `${TAG} visible`, code: "T", visible: true },
    { slug: `${TAG}_hidden`, label: `${TAG} hidden`, code: "T", visible: false },
  ]));
  const question = { topic: "rls", prompt: "Fixture row for the RLS check.", answer: "a", distractors: ["b", "c", "d"] };
  must("study_questions", await db.from("study_questions").insert([
    { ...question, code: `${TAG}-visible`, status: "approved" },
    { ...question, code: `${TAG}-hidden`, status: "draft" },
    { ...question, code: `${TAG}-flagged`, status: "approved", flagged_at: new Date().toISOString() },
    { ...question, code: `${TAG}-expired`, status: "approved", expires_on: "1999-01-01" },
  ]));
  must("concepts", await db.from("concepts").insert([
    { slug: `${TAG}-visible`, name: `${TAG} visible`, summary: "Fixture row.", status: "approved" },
    { slug: `${TAG}-hidden`, name: `${TAG} hidden`, summary: "Fixture row.", status: "draft" },
  ]));
  must("learn_facts", await db.from("learn_facts").insert([
    { lane: "law", when_label: "1999", who: `${TAG} visible`, what: "Fixture row.", status: "live" },
    { lane: "law", when_label: "1999", who: `${TAG} hidden`, what: "Fixture row.", status: "proposed" },
  ]));
  must("deals", await db.from("deals").insert([
    { company: `${TAG} visible`, announced_on: "1999-01-01", hidden: false },
    { company: `${TAG} hidden`, announced_on: "1999-01-01", hidden: true },
  ]));
}

export async function cleanupFixtures(db: SupabaseClient) {
  await db.from("companies").delete().like("slug", `${TAG}%`);
  await db.from("sources").delete().like("slug", `${TAG}%`);
  await db.from("digests").delete().like("markdown", `${TAG}%`);
  await db.from("deals").delete().like("company", `${TAG}%`);
  await db.from("indicators").delete().like("slug", `${TAG}%`);
  await db.from("study_questions").delete().like("code", `${TAG}%`);
  await db.from("concepts").delete().like("slug", `${TAG}%`);
  await db.from("learn_facts").delete().like("who", `${TAG}%`);
}

/** What anon must see: [table, select, filter column, filter pattern]. */
export const VISIBILITY_CASES = [
  ["companies", "slug", "slug", `${TAG}%`],
  ["sources", "slug", "slug", `${TAG}%`],
  ["digests", "markdown", "markdown", `${TAG}%`],
  ["deals", "company", "company", `${TAG}%`],
  ["indicators", "label", "slug", `${TAG}%`],
  ["study_questions", "code", "code", `${TAG}%`],
  ["concepts", "slug", "slug", `${TAG}%`],
  ["learn_facts", "who", "who", `${TAG}%`],
] as const;

/** Columns anon must NOT be able to select. */
export const PRIVATE_COLUMNS = [
  ["sources", "sender_match"],
  ["sources", "url"],
  ["digests", "user_id"],
  ["digests", "check_report"],
  ["companies", "source_item_id"],
  ["study_questions", "flagged_at"],
  ["study_questions", "status"],
  ["learn_facts", "status"],
  ["learn_facts", "reason"],
] as const;
