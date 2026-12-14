import Link from "next/link";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { verifyOwner } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toggleSource } from "./actions";

async function SourceAdminList() {
  await verifyOwner();
  const supabase = await createSupabaseServerClient();
  const { data: sources, error } = await supabase
    .from("sources")
    .select("id, name, kind, language, enabled, sender_match, url")
    .order("name");
  if (error) return <p className="text-sm text-destructive">Could not load sources: {error.message}</p>;

  return (
    <>
      <Link href="/admin/sources/new" className="mono mb-4 inline-block border border-[var(--ink-primary)] px-3 py-1 text-[11px] uppercase hover:bg-[var(--bg-vellum-subtle)]">
        Add source
      </Link>
      {!sources?.length ? (
        <EmptyState>No sources yet. Phase 1 seeds the feed and newsletter list.</EmptyState>
      ) : (
        sources.map((s) => (
          <div key={s.id} className="source-row">
            <div className="min-w-0">
              <Link href={`/admin/sources/${s.id}`} className="source-name hover:underline hover:underline-offset-4">
                {s.name}
              </Link>
              <p className="source-note truncate">{s.kind === "email" ? s.sender_match : s.url}</p>
            </div>
            <form action={toggleSource} className="shrink-0">
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="value" value={String(!s.enabled)} />
              <button type="submit" className={`mono text-[11px] uppercase ${s.enabled ? "ink-cleantech" : "text-[var(--ink-muted)]"}`}>
                {s.enabled ? "On" : "Off"}
              </button>
            </form>
          </div>
        ))
      )}
    </>
  );
}

export default function AdminSourcesPage() {
  return (
    <PageShell title="Sources" meta="Feeds and newsletters">
      <SourceAdminList />
    </PageShell>
  );
}
