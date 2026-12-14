import Link from "next/link";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { providerSpend, ptToday, type Budget, type SpendRow } from "@/lib/admin/spend";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const SECTIONS = [
  { title: "Proposals", href: "/admin/proposals", note: "Companies from growth rounds and energy deals in the news: approve, edit or reject." },
  { title: "Spend", href: "/admin/spend", note: "Credit, spend to date, cost per digest and a 30 day projection for Jev and Claude." },
  { title: "Digests", href: "/admin/digests", note: "Each daily and weekly digest: check report, publish or unpublish, send a test, resend." },
  { title: "Health", href: "/admin/health", note: "Daily runs, items per source, unknown senders, failures, Jev labels." },
  { title: "Companies", href: "/admin/companies", note: "Add, edit, approve or delete company cards and logos." },
  { title: "Deals", href: "/admin/deals", note: "Rounds and fund closes shown on the Deals tab." },
  { title: "Sources", href: "/admin/sources", note: "Feeds and newsletters; switch any of them on or off." },
  { title: "Indicators", href: "/admin/indicators", note: "The 8 numbers on the home page." },
  { title: "Appearance", href: "/admin/appearance", note: "Palette and the background photo for each tab." },
  { title: "Study", href: "/admin/study", note: "Flagged questions, leeches and the latest news questions." },
] as const;

async function Hub() {
  const owner = await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const [{ count }, spend, budgets] = await Promise.all([
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", "proposed"),
    supabase.from("llm_spend_daily").select("day, provider, stage, calls, cost_usd").limit(5000),
    supabase.from("budgets").select("provider, credit_loaded_usd, alert_threshold_usd"),
  ]);
  const lowCredit = providerSpend((spend.data ?? []) as SpendRow[], (budgets.data ?? []) as Budget[], ptToday()).filter((p) => p.alert);

  return (
    <>
      {lowCredit.map((p) => (
        <Link key={p.provider} href="/admin/spend" className="digest-item text-destructive">
          <span className="digest-meta mono">Low credit</span>
          <span className="digest-headline">
            {p.provider === "jev" ? "Jev" : "Claude"}: ${p.remaining.toFixed(2)} left
          </span>
        </Link>
      ))}
      {!!count && (
        <Link href="/admin/proposals" className="digest-item ink-grid">
          <span className="digest-meta mono">Waiting for review</span>
          <span className="digest-headline">
            {count} proposed {count === 1 ? "company" : "companies"}
          </span>
        </Link>
      )}
      {SECTIONS.map((s) => (
        <Link key={s.href} href={s.href} className="source-row group">
          <div>
            <div className="source-name group-hover:underline group-hover:underline-offset-4">{s.title}</div>
            <p className="source-note">{s.note}</p>
          </div>
          <span className="mono text-[var(--ink-muted)]" aria-hidden="true">→</span>
        </Link>
      ))}
      <p className="mono mt-8 text-[10px] tracking-[0.05em] text-[var(--ink-muted)] uppercase">Signed in as {owner.email}</p>
    </>
  );
}

export default function AdminPage() {
  return (
    <PageShell title="Admin hub" meta="Edit everything by hand">
      <Hub />
    </PageShell>
  );
}
