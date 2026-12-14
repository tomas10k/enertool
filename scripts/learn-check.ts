// Weekly: compare the live facts on Learn, Grid, Today with the last 8 days of published
// daily briefs. One Haiku call proposes changes; code validates them; each lands in
// learn_facts as status 'proposed' for the owner to approve or dismiss in Admin, Study.
// Usage: node scripts/learn-check.ts [--dry-run] [--days 8]
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODELS } from "../src/config/models.ts";
import {
  briefLinks, FACT_CHECK_PROMPT_VERSION, FACT_CHECK_SYSTEM, factCheckPrompt, proposalSchema, validateProposals,
} from "../src/lib/study/learn/factCheck.ts";
import type { LearnFact } from "../src/lib/study/learn/gridPlayers.ts";
import { anthropic, recordCall, stopStatus } from "./lib/claude.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const daysArg = args.indexOf("--days");
const days = daysArg >= 0 ? Number(args[daysArg + 1]) : 8;

const db = serviceClient(loadJobEnv());
const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const [factsRes, openRes, briefsRes] = await Promise.all([
  db.from("learn_facts").select("id, lane, sort_order, when_label, who, what, source_label, source_url, checked_at").eq("status", "live").order("lane").order("sort_order"),
  db.from("learn_facts").select("replaces").eq("status", "proposed"),
  db.from("digests").select("digest_date, markdown").eq("kind", "daily").not("published_at", "is", null).gte("digest_date", since).order("digest_date"),
]);
for (const r of [factsRes, openRes, briefsRes]) if (r.error) throw new Error(r.error.message);
const facts = (factsRes.data ?? []) as LearnFact[];
const briefs = (briefsRes.data ?? []).map((b) => ({ date: b.digest_date as string, markdown: b.markdown as string }));
if (!briefs.length) {
  console.log(`learn-check: no published briefs since ${since}; nothing to check.`);
  process.exit(0);
}

const started = Date.now();
const res = await anthropic().messages.parse({
  model: MODELS.extract.id,
  max_tokens: 6000,
  system: [{ type: "text", text: FACT_CHECK_SYSTEM, cache_control: { type: "ephemeral" } }],
  output_config: { format: zodOutputFormat(proposalSchema), effort: "low" },
  messages: [{ role: "user", content: factCheckPrompt(facts, briefs) }],
});
const status = stopStatus(res.stop_reason);
await recordCall(db, { runId: null, stage: "learn_check", model: res.model, promptVersion: FACT_CHECK_PROMPT_VERSION, usage: res.usage, status, latencyMs: Date.now() - started });
if (status !== "ok" || !res.parsed_output) throw new Error(`learn-check stopped: ${res.stop_reason}`);

const links = new Set(briefs.flatMap((b) => [...briefLinks(b.markdown)]));
const waiting = new Set((openRes.data ?? []).map((r) => r.replaces as string).filter(Boolean));
const { kept, dropped } = validateProposals(res.parsed_output.proposals, facts, links, waiting);

for (const d of dropped) console.log(`dropped: ${d}`);
for (const p of kept) console.log(`proposed: [${p.lane}] ${p.when_label} ${p.who}: ${p.what} (${p.reason})`);
if (dryRun) {
  console.log("learn-check: dry run, nothing written.");
  process.exit(0);
}

if (kept.length) {
  const sortOf = (p: (typeof kept)[number]) =>
    facts.find((f) => f.id === p.replaces_id)?.sort_order ?? Math.max(0, ...facts.filter((f) => f.lane === p.lane).map((f) => f.sort_order)) + 1;
  const { error } = await db.from("learn_facts").insert(
    kept.map((p) => ({
      lane: p.lane, sort_order: sortOf(p), when_label: p.when_label, who: p.who, what: p.what,
      source_label: p.source_label, source_url: p.source_url, status: "proposed", replaces: p.replaces_id, reason: p.reason,
    })),
  );
  if (error) throw new Error(error.message);
}
const { error: stampError } = await db.from("learn_facts").update({ checked_at: new Date().toISOString() }).eq("status", "live");
if (stampError) throw new Error(stampError.message);
console.log(`learn-check: ${kept.length} proposed, ${dropped.length} dropped, ${facts.length} facts checked against ${briefs.length} briefs.`);
