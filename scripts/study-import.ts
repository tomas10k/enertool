// Imports the study content (content/study/questions.csv and concepts.csv) into
// study_questions and concepts. Idempotent: questions match on code, concepts on slug.
// Edit the CSVs (status: draft | approved | retired), then run this again.
// A row retired in Admin stays retired; set it back in Admin, not here.
//
//   npm run study:import [-- --dry-run]

import { readFileSync } from "node:fs";
import { parseCsvRecords } from "../src/lib/study/csv.ts";
import { questionFromCsv, questionProblems, QUESTION_STATUSES } from "../src/lib/study/questions.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";

const dryRun = process.argv.includes("--dry-run");

const questions = parseCsvRecords(readFileSync("content/study/questions.csv", "utf8")).map(questionFromCsv);
const concepts = parseCsvRecords(readFileSync("content/study/concepts.csv", "utf8")).map((r) => {
  const status = r.status || "draft";
  if (!(QUESTION_STATUSES as readonly string[]).includes(status)) throw new Error(`concept ${r.slug}: bad status ${status}`);
  if (!r.slug || !r.name || !r.summary) throw new Error(`concept ${r.slug || "?"}: slug, name and summary are required`);
  const orNull = (s: string | undefined) => (s ? s : null);
  return { slug: r.slug, name: r.name, summary: r.summary, memory_hook: orNull(r.memory_hook), topic: orNull(r.topic), examples: orNull(r.examples), source: orNull(r.source), status };
});

const problems = questions.flatMap((q) => questionProblems(q).map((p) => `${q.code}: ${p}`));
if (problems.length) {
  console.error(`[study] fix these rows first:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

const count = (rows: { status: string }[]) =>
  Object.entries(rows.reduce<Record<string, number>>((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {}))
    .map(([s, n]) => `${n} ${s}`)
    .join(", ");
console.log(`[study] questions: ${count(questions)}; concepts: ${count(concepts)}`);
if (dryRun) process.exit(0);

const db = serviceClient(loadJobEnv());

const retired = async (table: "study_questions" | "concepts", key: "code" | "slug") => {
  const { data, error } = await db.from(table).select(key).eq("status", "retired");
  if (error) throw new Error(`${table}: ${error.message}`);
  return new Set((data as Record<string, string>[]).map((r) => r[key]!));
};

const keepRetired = async <T extends { status: string }>(table: "study_questions" | "concepts", key: "code" | "slug", rows: T[]) => {
  const done = await retired(table, key);
  const kept = rows.filter((r) => done.has((r as unknown as Record<string, string>)[key]!) && r.status !== "retired");
  if (kept.length) console.log(`[study] ${table}: ${kept.length} rows stay retired (retired in Admin)`);
  return rows.map((r) => (done.has((r as unknown as Record<string, string>)[key]!) ? { ...r, status: "retired" } : r));
};

const qRows = await keepRetired("study_questions", "code", questions.map((q) => ({ ...q, origin: "seed" as const })));
const qRes = await db.from("study_questions").upsert(qRows, { onConflict: "code" });
if (qRes.error) throw new Error(`study_questions: ${qRes.error.message}`);

const cRows = await keepRetired("concepts", "slug", concepts);
const cRes = await db.from("concepts").upsert(cRows, { onConflict: "slug" });
if (cRes.error) throw new Error(`concepts: ${cRes.error.message}`);

console.log(`[study] imported ${qRows.length} questions and ${cRows.length} concepts`);
