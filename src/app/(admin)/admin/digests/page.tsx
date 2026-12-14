import Link from "next/link";
import { PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { formatDate } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata = { title: "Digests · Admin · Enertool" };

async function Digests() {
  await verifyOwner();
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("digests")
    .select("id, kind, digest_date, word_count, sent_at, published_at, has_warning, trial, check_report")
    .order("digest_date", { ascending: false })
    .limit(60);
  if (!data?.length) return <p className="sheet-empty">No digests yet. The first one goes out on the next weekday morning.</p>;
  return (
    <div>
      {data.map((d) => {
        const report = (d.check_report ?? {}) as { problems?: string[]; cost_usd?: number };
        return (
          <Link key={d.id} href={`/admin/digests/${d.id}`} className="source-row group">
            <div>
              <div className="source-name group-hover:underline group-hover:underline-offset-4">
                {formatDate(d.digest_date)} <span className="mono text-[11px] text-[var(--ink-muted)] uppercase">{d.kind}</span>
              </div>
              <p className="source-note mono text-[12px]">
                <span className={cn(d.sent_at ? "ink-cleantech" : "text-destructive")}>{d.sent_at ? "sent" : "not sent"}</span>
                {" · "}
                <span className={cn(!d.published_at && "ink-grid")}>{d.published_at ? "published" : "unpublished"}</span>
                {d.trial && " · trial"}
                {d.has_warning && <span className="ink-grid"> · {report.problems?.length ?? 0} check issues</span>}
                {` · ${d.word_count} words · $${(report.cost_usd ?? 0).toFixed(3)}`}
              </p>
            </div>
            <span className="mono text-[var(--ink-muted)]" aria-hidden="true">→</span>
          </Link>
        );
      })}
    </div>
  );
}

export default function DigestsAdminPage() {
  return (
    <PageShell title="Digests" meta={<Link href="/admin">Admin</Link>}>
      <Digests />
    </PageShell>
  );
}
