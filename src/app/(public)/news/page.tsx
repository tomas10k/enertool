import Link from "next/link";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { formatDate, plainText } from "@/lib/format";
import { getDigests } from "@/lib/public/queries";

export const metadata = { title: "News · Enertool" };

async function DigestList() {
  const digests = await getDigests(60);
  if (!digests.length) return <EmptyState>The first digest is on its way.</EmptyState>;
  return (
    <div>
      {digests.map((d) => (
        <Link
          key={`${d.kind}-${d.digest_date}`}
          href={d.kind === "weekly" ? `/news/${d.digest_date}?kind=weekly` : `/news/${d.digest_date}`}
          className="digest-item group"
        >
          <div className="digest-meta mono">
            <span className={d.kind === "weekly" ? "ink-grid" : "ink-ai"}>{d.kind === "weekly" ? "Weekly roundup" : "Daily digest"}</span>
            <span>·</span>
            <span>{d.word_count.toLocaleString("en-US")} words</span>
          </div>
          <h2 className="digest-headline group-hover:underline group-hover:underline-offset-4">{formatDate(d.digest_date)}</h2>
          {d.lede && <p className="digest-summary line-clamp-3">{plainText(d.lede)}</p>}
        </Link>
      ))}
    </div>
  );
}

export default function NewsPage() {
  return (
    <PageShell title="News" meta="Daily digests">
      <DigestList />
    </PageShell>
  );
}
