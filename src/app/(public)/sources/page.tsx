import { PublisherMark } from "@/components/public/PublisherMark";
import { EmptyState, PageShell } from "@/components/shell/PageShell";
import { hostOfUrl, publisherOf } from "@/lib/digest/publisher";
import { publisherLogoSrc } from "@/lib/logo";
import { getSources } from "@/lib/public/queries";

export const metadata = { title: "Sources · Enertool" };

const KIND = {
  email: { label: "NEWSLETTER", ink: "ink-ai" },
  rss: { label: "FEED", ink: "ink-cleantech" },
  podcast: { label: "PODCAST", ink: "ink-grid" },
} as const;

async function Sources() {
  const sources = await getSources();
  if (!sources.length) return <EmptyState>The source list is being set up.</EmptyState>;
  return (
    <div>
      {sources.map((s) => {
        const domain = s.homepage ? (publisherOf(s.homepage, s.name).domain ?? hostOfUrl(s.homepage)) : null;
        const kind = KIND[s.is_podcast ? "podcast" : s.kind];
        return (
          <div key={s.slug} className="source-row items-center">
            <div className="flex min-w-0 items-center gap-5">
              <span className="source-logo">
                <PublisherMark src={publisherLogoSrc(domain)} name={s.name} href={s.homepage} />
              </span>
              <div className="min-w-0">
                <div className="source-name">
                  {s.homepage ? (
                    <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="hover:underline hover:underline-offset-4">
                      {s.name}
                    </a>
                  ) : (
                    s.name
                  )}
                </div>
                <p className="source-note">{[s.language === "es" ? "Español" : "English", s.default_region].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <span className={`mono shrink-0 text-[11px] ${kind.ink}`}>{kind.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function SourcesPage() {
  return (
    <PageShell title="Sources" meta="What the digest reads">
      <Sources />
    </PageShell>
  );
}
