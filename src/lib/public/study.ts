import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LearnFact } from "@/lib/study/learn/gridPlayers";
import type { ReviewState, StudyItem } from "@/lib/study/session";
import { anonClient, TAGS } from "./client";

// Study reads. Content is public (anon policies: approved, unflagged, unexpired), cached
// for minutes so the morning's news questions appear soon after the pipeline writes them.
// Progress is the owner's, read through the session client (RLS: owner only).

const QUESTION_COLUMNS =
  "id, code, topic, subtopic, difficulty, prompt, answer, distractors, explanation, source, variant_group, recall_ok, origin, news_date";
const CONCEPT_COLUMNS = "id, slug, name, summary, memory_hook, topic, examples, source";

export async function getStudyItems(): Promise<StudyItem[]> {
  "use cache";
  cacheTag(TAGS.study);
  cacheLife("minutes");
  const db = anonClient();
  const [qs, cs] = await Promise.all([
    db.from("study_questions").select(QUESTION_COLUMNS).order("code"),
    db.from("concepts").select(CONCEPT_COLUMNS).order("name"),
  ]);
  if (qs.error) console.error("[study] questions query failed:", qs.error.message);
  if (cs.error) console.error("[study] concepts query failed:", cs.error.message);
  const questions: StudyItem[] = (qs.data ?? []).map((q) => ({ type: "question" as const, ...q }));
  const concepts: StudyItem[] = (cs.data ?? []).map((c) => ({ type: "concept" as const, ...c, topic: c.topic ?? "grid" }));
  return [...questions, ...concepts];
}

/** Live facts for Learn, Grid, Today (anon policy: status live). */
export async function getLearnFacts(): Promise<LearnFact[]> {
  "use cache";
  cacheTag(TAGS.study);
  cacheLife("hours");
  const { data, error } = await anonClient()
    .from("learn_facts")
    .select("id, lane, sort_order, when_label, who, what, source_label, source_url, checked_at")
    .order("lane")
    .order("sort_order");
  if (error) console.error("[study] learn facts query failed:", error.message);
  return (data ?? []) as LearnFact[];
}

export interface OwnerProgress {
  reviews: (ReviewState & { reps: number })[];
  attempts: { item_type: string; item_id: string; answered_at: string; is_correct: boolean }[];
}

/** The owner's review state and the last 120 days of answers (streak, new cards today). */
export async function getOwnerProgress(userId: string): Promise<OwnerProgress> {
  const db = await createSupabaseServerClient();
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [rv, at] = await Promise.all([
    db.from("reviews").select("item_type, item_id, due_at, stability, state, lapses, reps").eq("user_id", userId),
    db.from("quiz_attempts").select("item_type, item_id, answered_at, is_correct").eq("user_id", userId).gte("answered_at", since).order("answered_at"),
  ]);
  if (rv.error) console.error("[study] reviews query failed:", rv.error.message);
  if (at.error) console.error("[study] attempts query failed:", at.error.message);
  return { reviews: (rv.data ?? []) as OwnerProgress["reviews"], attempts: at.data ?? [] };
}
