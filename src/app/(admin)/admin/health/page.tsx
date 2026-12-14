import Link from "next/link";
import { PageShell } from "@/components/shell/PageShell";
import { countBySourceDay, durationLabel, healthWindow } from "@/lib/admin/health";
import { verifyOwner } from "@/lib/auth/dal";
import { senderMatches } from "@/lib/ingest/gmailParse";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { retryDeadLetter } from "./actions";

const STATUS_INK: Record<string, string> = { succeeded: "ink-cleantech", partial: "ink-grid", failed: "text-destructive", running: "ink-ai", skipped: "" };
const h2 = "digest-meta mono mt-10 first:mt-0";

interface RunStatsView {
  email?: { stories?: number; unknownSenders?: Record<string, number>; accounts?: Record<string, { error?: string; filed?: number; fileError?: string }> };
  rss?: { errors?: Record<string, string> };
  store?: { inserted?: number; candidates?: number; duplicates?: number; unresolved?: number };
  sort?: { labeled?: number; failed?: number; costUsd?: number; model?: string };
  spotCheck?: { checked: number; agreed: number };
  digest?: { status: string; items?: number; words?: number; problems?: number; costUsd?: number };
  extract?: { extracted: number };
  deals?: { inserted: number; lastRounds: number; error?: string };
  propose?: { proposed: string[]; failed: number; error?: string };
  stories?: { classify: { routes: Record<string, number>; jevCalls: number; error?: string } | null; log?: { logged?: number; newStories?: number; pruned?: number }; error?: string };
}

async function Health() {
  await verifyOwner();
  const db = await createSupabaseServerClient();
  const { days, since } = healthWindow();

  const [runs, sources, items, dead, labels, checks] = await Promise.all([
    db.from("runs").select("id, run_date, status, trigger, started_at, finished_at, stats, error").order("started_at", { ascending: false }).limit(10),
    db.from("sources").select("id, name, kind, enabled, sender_match").order("name"),
    db.from("items").select("source_id, created_at").gte("created_at", since).limit(20000),
    db.from("dead_letters").select("id, stage, error, created_at, payload").is("resolved_at", null).order("created_at", { ascending: false }).limit(50),
    db.from("item_labels").select("section, relevance, created_at, items(title, canonical_url, sources(name))").order("created_at", { ascending: false }).limit(20),
    db.from("label_checks").select("agree, jev_section, jev_relevance, check_section, check_relevance, created_at, items(title)").gte("created_at", since).order("created_at", { ascending: false }).limit(200),
  ]);
  const checkRows = checks.data ?? [];
  const agreed = checkRows.filter((c) => c.agree).length;

  const enabledSources = (sources.data ?? []).filter((s) => s.enabled);
  const counts = countBySourceDay(items.data ?? [], enabledSources.map((s) => s.id), days);
  const latest = runs.data?.[0]?.stats as RunStatsView | undefined;
  const unknown = Object.entries(latest?.email?.unknownSenders ?? {})
    .filter(([addr]) => !(sources.data ?? []).some((s) => s.sender_match && senderMatches(addr, s.sender_match)))
    .sort((a, b) => b[1] - a[1]);

  return (
    <>
      <h2 className={h2}>Last runs</h2>
      {!runs.data?.length && <p className="sheet-empty">No runs yet.</p>}
      {runs.data?.map((r) => {
        const s = (r.stats ?? {}) as RunStatsView;
        return (
          <div key={r.id} className="source-row">
            <div>
              <div className="source-name text-[16px]">
                {r.run_date} <span className={cn("mono text-[11px] uppercase", STATUS_INK[r.status])}>{r.status}</span>
                <span className="mono ml-2 text-[10px] text-[var(--ink-muted)] uppercase">{r.trigger} · {durationLabel(r.started_at, r.finished_at)}</span>
              </div>
              <p className="source-note mono text-[12px]">
                stored {s.store?.inserted ?? 0}/{s.store?.candidates ?? 0} · dupes {s.store?.duplicates ?? 0} · unresolved {s.store?.unresolved ?? 0} · labeled {s.sort?.labeled ?? 0} · failed {s.sort?.failed ?? 0} · Jev ${(s.sort?.costUsd ?? 0).toFixed(4)}
              </p>
              {(s.digest || s.spotCheck) && (
                <p className="source-note mono text-[12px]">
                  {s.digest && `digest ${s.digest.status} · ${s.digest.items ?? 0} items · ${s.digest.words ?? 0} words · ${s.digest.problems ?? 0} check issues · $${(s.digest.costUsd ?? 0).toFixed(3)}`}
                  {s.digest && s.spotCheck && " · "}
                  {s.spotCheck && `spot check ${s.spotCheck.agreed}/${s.spotCheck.checked} agree`}
                </p>
              )}
              {s.stories && (
                <p className={cn("source-note mono text-[12px]", (s.stories.error || s.stories.classify?.error) && "text-destructive")}>
                  {`story log: ${s.stories.classify?.routes.new ?? 0} new · dropped ${(s.stories.classify?.routes.repeat ?? 0) + (s.stories.classify?.routes.used ?? 0)} · developing ${s.stories.classify?.routes.developing ?? 0} · full items ${s.stories.classify?.routes.decision ?? 0} · reads ${s.stories.classify?.routes.read ?? 0} · ${s.stories.log?.newStories ?? 0} stories opened · ${s.stories.log?.pruned ?? 0} pruned`}
                  {(s.stories.error || s.stories.classify?.error) && ` · failed: ${s.stories.error ?? s.stories.classify?.error}`}
                </p>
              )}
              {(s.extract || s.deals || s.propose) && (
                <p className={cn("source-note mono text-[12px]", (s.deals?.error || s.propose?.error) && "text-destructive")}>
                  {`extracted ${s.extract?.extracted ?? 0} · deals +${s.deals?.inserted ?? 0}${s.deals?.lastRounds ? ` (${s.deals.lastRounds} last rounds)` : ""} · proposed ${s.propose?.proposed.length ?? 0}${s.propose?.proposed.length ? ` (${s.propose.proposed.join(", ")})` : ""}`}
                  {s.deals?.error && ` · deals failed: ${s.deals.error}`}
                  {s.propose?.error && ` · propose failed: ${s.propose.error}`}
                </p>
              )}
              {Object.entries(s.email?.accounts ?? {}).filter(([, a]) => a.filed || a.fileError).map(([acct, a]) => (
                <p key={acct} className={cn("mono text-[11px]", a.fileError ? "text-destructive" : "text-[var(--ink-muted)]")}>
                  inbox {acct}: {a.fileError ? `filing failed: ${a.fileError}` : `${a.filed} newsletters filed under Enertool`}
                </p>
              ))}
              {r.error && <p className="text-xs text-destructive">{r.error}</p>}
              {Object.entries(s.rss?.errors ?? {}).map(([slug, e]) => (
                <p key={slug} className="mono text-[11px] text-destructive">feed {slug}: {e}</p>
              ))}
              {Object.entries(s.email?.accounts ?? {}).filter(([, a]) => a.error).map(([acct, a]) => (
                <p key={acct} className="mono text-[11px] text-destructive">inbox {acct}: {a.error}</p>
              ))}
            </div>
          </div>
        );
      })}

      <h2 className={h2}>Sources · items per day (PT)</h2>
      <div className="overflow-x-auto">
        <table className="mono w-full text-[11px]">
          <thead className="text-[var(--ink-muted)]">
            <tr>
              <th className="py-1 text-left font-normal">Source</th>
              {days.map((d) => <th key={d} className="px-1 text-right font-normal">{d.slice(5)}</th>)}
            </tr>
          </thead>
          <tbody>
            {enabledSources.map((src) => {
              const c = counts.find((x) => x.sourceId === src.id)!;
              return (
                <tr key={src.id} className="border-t border-[var(--border-hairline)]">
                  <td className={cn("py-1 pr-2", c.silent3Days && "text-destructive")}>{src.name}{c.silent3Days && " · silent 3 days"}</td>
                  {days.map((d) => <td key={d} className="px-1 text-right">{c.byDay[d] || "·"}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className={h2}>Unknown senders (last run)</h2>
      {!unknown.length && <p className="sheet-empty">None. Every newsletter matched a source.</p>}
      {unknown.map(([addr, n]) => (
        <div key={addr} className="source-row">
          <span className="mono text-[13px]">{addr} <span className="text-[var(--ink-muted)]">× {n}</span></span>
          <Link href={`/admin/sources/new?sender=${encodeURIComponent(addr)}`} className="mono text-[11px] uppercase underline-offset-4 hover:underline">Add as source</Link>
        </div>
      ))}

      <h2 className={h2}>Dead letters</h2>
      {!dead.data?.length && <p className="sheet-empty">Nothing failed.</p>}
      {dead.data?.map((d) => (
        <div key={d.id} className="source-row">
          <div className="min-w-0">
            <div className="mono text-[11px] uppercase">{d.stage} · {new Date(d.created_at).toLocaleString("en-US", { timeZone: "America/Los_Angeles" })}</div>
            <p className="source-note truncate">{(d.payload as { title?: string })?.title ?? ""} {d.error}</p>
          </div>
          <form action={retryDeadLetter}>
            <input type="hidden" name="id" value={d.id} />
            <button type="submit" className="mono text-[11px] uppercase underline-offset-4 hover:underline">Retry</button>
          </form>
        </div>
      ))}

      <h2 className={h2}>Jev spot check · last 7 days</h2>
      {!checkRows.length && <p className="sheet-empty">No spot checks yet. Sonnet relabels about 5% of each run blind.</p>}
      {!!checkRows.length && (
        <p className="source-note">
          {agreed} of {checkRows.length} agree ({Math.round((agreed / checkRows.length) * 100)}%): same section and relevance within one level.
        </p>
      )}
      {checkRows.filter((c) => !c.agree).slice(0, 12).map((c, i) => (
        <div key={i} className="source-row">
          <p className="min-w-0 truncate text-[15px]">{(c.items as unknown as { title: string } | null)?.title}</p>
          <span className="mono shrink-0 text-[11px] uppercase">
            Jev {c.jev_section} {Math.round(c.jev_relevance * 4)} · Sonnet {c.check_section} {Math.round(c.check_relevance * 4)}
          </span>
        </div>
      ))}

      <h2 className={h2}>Latest Jev labels</h2>
      {labels.data?.map((l, i) => {
        const item = l.items as unknown as { title: string; canonical_url: string | null; sources: { name: string } | null } | null;
        return (
          <div key={i} className="source-row">
            <div className="min-w-0">
              <p className="truncate text-[15px]">{item?.title}</p>
              <p className="mono text-[10px] text-[var(--ink-muted)] uppercase">{item?.sources?.name}</p>
            </div>
            <span className="mono shrink-0 text-[11px] uppercase">{l.section} · {Math.round(l.relevance * 100)}</span>
          </div>
        );
      })}
    </>
  );
}

export default function HealthPage() {
  return (
    <PageShell title="Health" meta="Pipeline runs and sources" wide>
      <Health />
    </PageShell>
  );
}
