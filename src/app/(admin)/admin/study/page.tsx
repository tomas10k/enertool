import Link from "next/link";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { getOwnerProgress } from "@/lib/public/study";
import { computeStats, isLeech, LEECH_LAPSES } from "@/lib/study/stats";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reviewFact, updateQuestion } from "./actions";

interface Q {
  id: string;
  code: string;
  prompt: string;
  answer: string;
  status: string;
  origin: string;
  news_date: string | null;
  flagged_at: string | null;
}

function QuestionRow({ q, note, ops }: { q: Q; note?: string; ops: ("retire" | "unflag" | "restore")[] }) {
  const label = { retire: "Retire", unflag: "Keep", restore: "Restore" };
  return (
    <div className="ledger-row no-logo">
      <div>
        <p className="company-name text-[16px]">{q.prompt}</p>
        <p className="company-thesis">{q.answer}</p>
      </div>
      <div className="vertical-label mono">{q.code}{note ? ` · ${note}` : ""}</div>
      <div className="flex gap-3">
        {ops.map((op) => (
          <form key={op} action={updateQuestion}>
            <input type="hidden" name="id" value={q.id} />
            <input type="hidden" name="op" value={op} />
            <button type="submit" className="mono text-[10px] uppercase underline-offset-4 hover:underline">{label[op]}</button>
          </form>
        ))}
      </div>
    </div>
  );
}

interface Fact {
  id: string;
  lane: string;
  when_label: string;
  who: string;
  what: string;
  source_label: string | null;
  source_url: string | null;
  replaces: string | null;
  reason: string | null;
}

function FactProposal({ f, old }: { f: Fact; old?: Fact }) {
  return (
    <div className="ledger-row no-logo">
      <div>
        {old && <p className="company-thesis line-through">{old.when_label} · {old.who}: {old.what}</p>}
        <p className="company-name text-[16px]">{f.when_label} · {f.who}: {f.what}</p>
        <p className="company-thesis">
          {f.reason}{" "}
          {f.source_url && (
            <a href={f.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{f.source_label ?? "Source"}</a>
          )}
        </p>
      </div>
      <div className="vertical-label mono">{f.lane}{old ? " · update" : " · new"}</div>
      <div className="flex gap-3">
        {(["approve", "dismiss"] as const).map((op) => (
          <form key={op} action={reviewFact}>
            <input type="hidden" name="id" value={f.id} />
            <input type="hidden" name="op" value={op} />
            <button type="submit" className="mono text-[10px] uppercase underline-offset-4 hover:underline">{op === "approve" ? "Approve" : "Dismiss"}</button>
          </form>
        ))}
      </div>
    </div>
  );
}

async function StudyAdmin() {
  const owner = await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const [qs, progress, fs] = await Promise.all([
    supabase.from("study_questions").select("id, code, prompt, answer, status, origin, news_date, flagged_at").order("code"),
    getOwnerProgress(owner.userId),
    supabase.from("learn_facts").select("id, lane, when_label, who, what, source_label, source_url, replaces, reason, status").in("status", ["live", "proposed"]),
  ]);
  const allFacts = (fs.data ?? []) as (Fact & { status: string })[];
  const factById = new Map(allFacts.map((f) => [f.id, f]));
  const proposals = allFacts.filter((f) => f.status === "proposed");
  if (qs.error) return <p className="text-sm text-destructive">Could not load questions: {qs.error.message}</p>;
  const questions = (qs.data ?? []) as Q[];
  const byId = new Map(questions.map((q) => [q.id, q]));
  const stats = computeStats(progress.attempts);

  const count = (pred: (q: Q) => boolean) => questions.filter(pred).length;
  const flagged = questions.filter((q) => q.flagged_at && q.status !== "retired");
  const leeches = progress.reviews.filter((r) => isLeech(r) && r.item_type === "question" && byId.has(r.item_id)).sort((a, b) => b.lapses - a.lapses);
  const news = questions.filter((q) => q.origin === "news").sort((a, b) => (b.news_date ?? "").localeCompare(a.news_date ?? "")).slice(0, 9);

  return (
    <>
      <p className="mono mb-6 text-[12px] uppercase tracking-wide text-[var(--ink-secondary)]">
        {count((q) => q.status === "approved")} approved · {count((q) => q.status === "draft")} draft · {count((q) => q.status === "retired")} retired
        {" · "}{stats.streak} day streak · {stats.answeredToday} answered today
      </p>
      <p className="company-thesis mb-8">
        Content lives in <code>content/study/*.csv</code>: edit there, set status to approved, then run <code>npm run study:import</code>.{" "}
        <Link href="/study" className="underline underline-offset-4">Open Study</Link>
      </p>

      <h2 className="mono mb-2 text-[11px] uppercase text-[var(--ink-muted)]">Learn, Grid, Today: updates to review ({proposals.length})</h2>
      {fs.error && <p className="text-sm text-destructive">Could not load facts: {fs.error.message}</p>}
      {proposals.length ? (
        proposals.map((f) => <FactProposal key={f.id} f={f} old={f.replaces ? factById.get(f.replaces) : undefined} />)
      ) : (
        <EmptyState>Nothing to review. Each Sunday the check compares the Today facts with the week&apos;s briefs; changes it finds wait here.</EmptyState>
      )}

      <h2 className="mono mb-2 mt-10 text-[11px] uppercase text-[var(--ink-muted)]">Flagged ({flagged.length})</h2>
      {flagged.length ? flagged.map((q) => <QuestionRow key={q.id} q={q} ops={["unflag", "retire"]} />) : <EmptyState>Nothing flagged.</EmptyState>}

      <h2 className="mono mb-2 mt-10 text-[11px] uppercase text-[var(--ink-muted)]">Leeches: missed {LEECH_LAPSES} or more times ({leeches.length})</h2>
      {leeches.length ? (
        leeches.map((r) => <QuestionRow key={r.item_id} q={byId.get(r.item_id)!} note={`${r.lapses} misses`} ops={["retire"]} />)
      ) : (
        <EmptyState>No leeches. A card you keep missing shows here: rewrite it in the CSV or retire it.</EmptyState>
      )}

      <h2 className="mono mb-2 mt-10 text-[11px] uppercase text-[var(--ink-muted)]">Latest news questions</h2>
      {news.length ? (
        news.map((q) => <QuestionRow key={q.id} q={q} note={q.news_date ?? undefined} ops={q.status === "retired" ? ["restore"] : ["retire"]} />)
      ) : (
        <EmptyState>None yet. The daily run writes up to 3 after the brief is sent.</EmptyState>
      )}
    </>
  );
}

export default function StudyPage() {
  return (
    <PageShell title="Study" meta="Questions, flags and leeches" wide>
      <StudyAdmin />
    </PageShell>
  );
}
