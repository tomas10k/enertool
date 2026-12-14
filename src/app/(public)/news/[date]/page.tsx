import Link from "next/link";
import { notFound } from "next/navigation";
import { DigestView } from "@/components/public/DigestView";
import { PageShell } from "@/components/shell/PageShell";
import { formatDate } from "@/lib/format";
import { markdownToHtml } from "@/lib/markdown";
import { getDigest } from "@/lib/public/queries";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function Digest({ params, searchParams }: PageProps<"/news/[date]">) {
  const { date } = await params;
  const { kind } = await searchParams;
  if (!DATE.test(date)) notFound();
  const digest = await getDigest(date, kind === "weekly" ? "weekly" : "daily");
  if (!digest) notFound();

  return (
    <>
      <div className="digest-meta mono mb-6">
        <span className={digest.kind === "weekly" ? "ink-grid" : "ink-ai"}>
          {digest.kind === "weekly" ? "Weekly roundup" : "Daily digest"}
        </span>
        <span>·</span>
        <span>{formatDate(digest.digest_date)}</span>
      </div>
      {digest.content ? (
        <DigestView d={digest.content} />
      ) : (
        /* Older digests without structured content: markdownToHtml escapes all text and renders only http(s) links. */
        <div className="digest" dangerouslySetInnerHTML={{ __html: markdownToHtml(digest.markdown, "web") }} />
      )}
      <Link href="/news" className="sheet-date mono mt-10 inline-block">
        All digests
      </Link>
    </>
  );
}

export default function DigestPage(props: PageProps<"/news/[date]">) {
  return (
    <PageShell title="Digest">
      <Digest {...props} />
    </PageShell>
  );
}
