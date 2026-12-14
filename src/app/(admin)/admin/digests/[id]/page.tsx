import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StoryRouting } from "@/components/admin/StoryRouting";
import { DigestView } from "@/components/public/DigestView";
import { PageShell } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";
import { serverEnv } from "@/config/env.server";
import { verifyOwner } from "@/lib/auth/dal";
import type { DigestContent } from "@/lib/digest/types";
import { formatDate } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { resend, sendTest, togglePublished } from "../actions";

async function DigestAdmin({ params }: PageProps<"/admin/digests/[id]">) {
  await verifyOwner();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await createSupabaseServerClient();
  const { data: d } = await db
    .from("digests")
    .select("id, kind, digest_date, content, word_count, sent_at, published_at, trial, check_report")
    .eq("id", id)
    .maybeSingle();
  if (!d) notFound();
  const report = (d.check_report ?? {}) as { problems?: string[]; candidates?: number; cost_usd?: number };
  const canSend = Boolean(serverEnv.RESEND_API_KEY) && Boolean(d.content);
  const sentAt = d.sent_at ? new Date(d.sent_at).toLocaleString("en-US", { timeZone: "America/Los_Angeles" }) : null;

  return (
    <>
      <div className="digest-meta mono">
        <span>{d.kind}</span>
        <span>·</span>
        <span>{formatDate(d.digest_date)}</span>
        {d.trial && <span className="ink-grid">trial</span>}
      </div>
      <p className="source-note mono text-[12px]">
        {sentAt ? `sent ${sentAt} PT` : "not sent"} · {d.published_at ? "published on /news" : "unpublished"} · {d.word_count} words · {report.candidates ?? 0} inputs · $
        {(report.cost_usd ?? 0).toFixed(3)}
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <form action={togglePublished}>
          <input type="hidden" name="id" value={d.id} />
          <input type="hidden" name="publish" value={d.published_at ? "0" : "1"} />
          <Button type="submit" variant="outline" size="sm">
            {d.published_at ? "Unpublish" : "Publish"}
          </Button>
        </form>
        <form action={sendTest}>
          <input type="hidden" name="id" value={d.id} />
          <Button type="submit" variant="outline" size="sm" disabled={!canSend}>
            Send test to me
          </Button>
        </form>
        <form action={resend}>
          <input type="hidden" name="id" value={d.id} />
          <Button type="submit" variant="outline" size="sm" disabled={!canSend}>
            Resend
          </Button>
        </form>
        {d.published_at && (
          <Link
            href={d.kind === "weekly" ? `/news/${d.digest_date}?kind=weekly` : `/news/${d.digest_date}`}
            className="mono self-center text-[11px] uppercase underline underline-offset-4"
          >
            View on /news
          </Link>
        )}
      </div>
      {!serverEnv.RESEND_API_KEY && <p className="mono mt-2 text-[11px] text-[var(--ink-muted)]">Sending from here needs RESEND_API_KEY on Vercel.</p>}

      <h2 className="digest-meta mono mt-8">Check report</h2>
      {report.problems?.length ? (
        <ul className="mono list-disc pl-5 text-[12px] text-[var(--ink-secondary)]">
          {report.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p className="source-note">All checks passed.</p>
      )}

      {d.kind === "daily" && (
        <>
          <h2 className="digest-meta mono mt-8">Repeats handled</h2>
          <StoryRouting date={d.digest_date} />
        </>
      )}

      <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
        {d.content ? <DigestView d={d.content as DigestContent} /> : <p className="sheet-empty">No structured content stored.</p>}
      </div>
    </>
  );
}

export default function DigestAdminPage(props: PageProps<"/admin/digests/[id]">) {
  return (
    <PageShell title="Digest" meta={<Link href="/admin/digests">Digests</Link>}>
      <DigestAdmin {...props} />
    </PageShell>
  );
}
