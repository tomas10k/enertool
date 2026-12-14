import { z } from "zod";
import { dashViolations } from "../companies/describe.ts";

// A multiple choice question as stored in study_questions. Shared by the seed import
// (content/study/questions.csv) and the daily news questions.

export const QUESTION_STATUSES = ["draft", "approved", "retired"] as const;

export const questionRow = z.object({
  code: z.string().min(1),
  status: z.enum(QUESTION_STATUSES),
  topic: z.string().min(1),
  subtopic: z.string().nullable(),
  mode: z.enum(["drill", "scenario"]),
  layer: z.enum(["role", "name", "why", "fact"]).nullable(),
  difficulty: z.number().int().min(1).max(3).nullable(),
  prompt: z.string().min(1),
  answer: z.string().min(1),
  distractors: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  explanation: z.string().nullable(),
  source: z.string().nullable(),
  variant_group: z.string().nullable(),
  recall_ok: z.boolean(),
  expires_on: z.iso.date().nullable(),
});
export type QuestionRow = z.infer<typeof questionRow>;

const orNull = (s: string | undefined) => (s && s.trim() ? s.trim() : null);

/** One CSV record (content/study/questions.csv) to a row; throws on bad values. */
export function questionFromCsv(r: Record<string, string>): QuestionRow {
  return questionRow.parse({
    code: r.code,
    status: r.status || "draft",
    topic: r.topic,
    subtopic: orNull(r.subtopic),
    mode: r.mode || "drill",
    layer: orNull(r.layer),
    difficulty: r.difficulty ? Number(r.difficulty) : null,
    prompt: r.prompt,
    answer: r.answer,
    distractors: [r.distractor_1, r.distractor_2, r.distractor_3],
    explanation: orNull(r.explanation),
    source: orNull(r.source),
    variant_group: orNull(r.variant_group),
    recall_ok: /^(yes|true|1)$/i.test(r.recall_ok ?? ""),
    expires_on: orNull(r.expires_on),
  });
}

/** The longest the answer may be relative to the longest distractor (length is a giveaway). */
export const MAX_ANSWER_RATIO = 1.6;

/** Problems that make a question unfair or off style; empty when it is fine. */
export function questionProblems(
  q: Pick<QuestionRow, "prompt" | "answer" | "distractors" | "explanation">,
  allowed: string[] = [],
): string[] {
  const problems: string[] = [];
  const options = [q.answer, ...q.distractors].map((o) => o.trim().toLowerCase());
  if (new Set(options).size !== 4) problems.push("the four options must all differ");
  const longest = Math.max(...q.distractors.map((d) => d.length));
  if (q.answer.length > longest * MAX_ANSWER_RATIO) problems.push("the answer is much longer than every distractor; balance the lengths");
  for (const [where, text] of [["prompt", q.prompt], ["answer", q.answer], ["explanation", q.explanation ?? ""], ...q.distractors.map((d) => ["distractor", d])] as const) {
    const d = dashViolations(text, allowed);
    if (d.length) problems.push(`${where}: remove hyphens or dashes in ${d.slice(0, 3).join(", ")}`);
  }
  return problems;
}
