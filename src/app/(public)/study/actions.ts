"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { verifyOwner } from "@/lib/auth/dal";
import { TAGS } from "@/lib/public/client";
import { gradeFor, reviewCard, reviewColumns } from "@/lib/study/schedule";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const answerInput = z.object({
  itemType: z.enum(["question", "concept", "company"]),
  itemId: z.uuid(),
  mode: z.enum(["choice", "recall"]),
  isCorrect: z.boolean(),
  confidence: z.enum(["knew", "unsure"]).nullable(),
  ms: z.number().int().min(0).max(3_600_000).nullable(),
});
export type AnswerInput = z.infer<typeof answerInput>;

/** One answer: update the FSRS card and log the attempt. Owner only. */
export async function recordAnswer(raw: AnswerInput): Promise<{ ok: true; dueAt: string } | { ok: false; error: string }> {
  const owner = await verifyOwner();
  const parsed = answerInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Invalid answer." };
  const a = parsed.data;
  const db = await createSupabaseServerClient();
  const now = new Date();

  const { data: existing, error: readError } = await db
    .from("reviews")
    .select("card")
    .eq("user_id", owner.userId)
    .eq("item_type", a.itemType)
    .eq("item_id", a.itemId)
    .maybeSingle();
  if (readError) return { ok: false, error: readError.message };

  const grade = gradeFor(a.isCorrect, a.confidence);
  const card = await reviewCard(existing?.card ?? null, grade, now);
  const cols = reviewColumns(card);

  const up = await db
    .from("reviews")
    .upsert({ user_id: owner.userId, item_type: a.itemType, item_id: a.itemId, ...cols }, { onConflict: "user_id,item_type,item_id" });
  if (up.error) return { ok: false, error: up.error.message };

  const log = await db.from("quiz_attempts").insert({
    user_id: owner.userId, item_type: a.itemType, item_id: a.itemId, mode: a.mode, is_correct: a.isCorrect,
    rating: grade, ms_to_answer: a.ms, answered_at: now.toISOString(),
  });
  if (log.error) return { ok: false, error: log.error.message };
  return { ok: true, dueAt: cols.due_at };
}

/** "Bad question": hide it from Study until fixed or retired in Admin. Owner only. */
export async function flagQuestion(id: string): Promise<{ ok: boolean }> {
  await verifyOwner();
  if (!z.uuid().safeParse(id).success) return { ok: false };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("study_questions").update({ flagged_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false };
  updateTag(TAGS.study);
  return { ok: true };
}
