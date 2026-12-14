import Link from "next/link";
import { PublisherMark } from "@/components/public/PublisherMark";
import { publisherOf } from "@/lib/digest/publisher";
import { publisherLogoSrc } from "@/lib/logo";
import type { DigestContent } from "@/lib/digest/types";

// Renders a stored digest (digests.content) in the mockup style. React escapes all
// text; links are rendered only when they are http(s).

const safe = (url: string) => (/^https?:\/\//i.test(url) ? url : null);

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  const url = safe(href);
  if (!url) return <>{children}</>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="underline decoration-[var(--border-hairline)] underline-offset-2 hover:decoration-current">
      {children}
    </a>
  );
}

/** Section titles: large and serif, so it is always clear which section a story is in. */
const h2 = "sec-title mt-12 border-t pt-4 text-[30px] leading-tight font-normal tracking-[-0.02em]";

/** The original publisher's wordmark, top right of a story, linking to the article. */
function PublisherLogo({ url, fallback }: { url: string; fallback: string }) {
  const pub = publisherOf(url, fallback);
  return <PublisherMark src={publisherLogoSrc(pub.domain)} name={pub.name} href={safe(url)} />;
}

/** A Still developing line: full width, the outlet's name at its end. */
function Update({ x, tag }: { x: { line: string; source: string; url: string }; tag: boolean }) {
  return (
    <p className="digest-item digest-summary">
      {tag && <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Update</span>}
      <Out href={x.url}>{x.line}</Out> <span className="mono text-[10px] whitespace-nowrap uppercase text-[var(--ink-muted)]">{publisherOf(x.url, x.source).name}</span>
    </p>
  );
}

/** The writer's **bold** key phrases, colored by section ({energy} tags in Today); React escapes the text. */
function Rich({ text, section }: { text: string; section?: string }) {
  return (
    <>
      {text.split(/\*\*([^*]+)\*\*/).map((part, n) => {
        if (n % 2 === 0) return part;
        const m = part.match(/^\{(\w+)\}/);
        const key = m?.[1] ?? section;
        return (
          <strong key={n} className={`font-semibold ${key ? `sec-${key} sec-headline` : "text-[var(--ink-primary)]"}`}>
            {m ? part.slice(m[0].length) : part}
          </strong>
        );
      })}
    </>
  );
}

/** List format: one line per story with its outlet's mark, grouped under subsection labels. */
function StoryList({ items }: { items: DigestContent["sections"][number]["items"] }) {
  return (
    <div>
      {items.map((i, n) => (
        <div key={i.url + i.headline}>
          {i.sub && i.sub !== items[n - 1]?.sub && <h3 className="sec-headline mono mt-6 mb-1 text-[14px] font-bold tracking-[0.07em] uppercase">{i.sub}</h3>}
          <div className="digest-item flex items-start justify-between gap-4">
            <p className="text-[16px] leading-snug text-[var(--ink-primary)]">
              {i.deal && <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Deal</span>}
              <Out href={i.url}>{i.headline}</Out>
            </p>
            <PublisherLogo url={i.url} fallback={i.source} />
          </div>
        </div>
      ))}
    </div>
  );
}

const WEEKEND_LABEL: Record<string, string> = { energy: "Energy", macro: "Macro", tech: "Tech", mexico: "México", spain_europe: "España y Europa", wildcard: "World" };

/** Weekly stories format: headline, what happened, then the best read with why and its outlet's mark. */
function WeekStoryItem({ i }: { i: DigestContent["sections"][number]["items"][number] }) {
  return (
    <article className="digest-item">
      <h3 className="digest-headline font-semibold">{i.headline}</h3>
      <p className="digest-summary">{i.summary}</p>
      {i.read && (
        <div className="mt-2 flex items-start justify-between gap-4">
          <p className="digest-summary text-[15px]">
            <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Best read</span>
            <Out href={i.read.url}>{i.read.headline}</Out>
            {i.read.line && <>. {i.read.line}</>}
          </p>
          <PublisherLogo url={i.read.url} fallback={i.read.source} />
        </div>
      )}
    </article>
  );
}

export function DigestView({ d }: { d: DigestContent }) {
  const weekly = d.kind === "weekly";
  const loose = (d.developing ?? []).filter((x) => !x.section);
  const stories = d.format === "stories";
  return (
    <div>
      {weekly && <h2 className={h2.replace("mt-12", "mt-0")}>{stories ? "The week in review" : "The week in one paragraph"}</h2>}
      {d.today
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, n) => (
          <p key={n} className={`${stories ? "mb-4 text-[17px]" : "text-[18px]"} leading-[1.6] text-[var(--ink-primary)]`}>
            <Rich text={p.trim()} />
          </p>
        ))}

      {!!loose.length && (
        <section>
          <h2 className={h2}>Still developing</h2>
          {loose.map((x) => (
            <Update key={x.url} x={x} tag={false} />
          ))}
        </section>
      )}
      {!!d.big?.length && (
        <section>
          <h2 className={h2}>The week&apos;s big stories</h2>
          {d.big.map((b) => (
            <article key={b.title} className="digest-item">
              <h3 className="digest-headline">{b.title}</h3>
              <p className="digest-summary">{b.text}</p>
              {b.read && (
                <p className="digest-summary mt-2 text-[15px]">
                  <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Best read</span>
                  <Out href={b.read.url}>{b.read.headline}</Out> <span className="mono text-[10px] uppercase text-[var(--ink-muted)]">{b.read.source}</span> {b.read.line}
                </p>
              )}
            </article>
          ))}
        </section>
      )}

      {d.sections.map((s) => {
        if (weekly && !s.synthesis) return null;
        const updates = (d.developing ?? []).filter((x) => x.section === s.key);
        return (
          <section key={s.key} className={`sec-${s.key} sec-body`}>
            <h2 className={h2}>{s.title}</h2>
            {s.synthesis && (
              <p className="digest-summary">
                <Rich text={s.synthesis} section={s.key} />
              </p>
            )}
            {s.note && (
              <p className="digest-summary mt-3 mb-2 text-[15px]">
                <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Context</span>
                {s.note.text}
                {s.note.slug && (
                  <>
                    {" "}
                    <Link href={`/companies/${s.note.slug}`} className="underline underline-offset-2">
                      {s.note.name}
                    </Link>
                  </>
                )}
              </p>
            )}
            {stories && s.items.map((i) => <WeekStoryItem key={i.url + i.headline} i={i} />)}
            {!weekly && !s.items.length && !updates.length && <p className="digest-summary italic text-[var(--ink-muted)]">No major moves.</p>}
            {d.format === "list" && <StoryList items={s.items} />}
            {!d.format && s.items.map((i) => (
              <article key={i.url + i.headline} className="digest-item">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="digest-headline sec-headline">
                    <Out href={i.url}>{i.headline}</Out>
                  </h3>
                  <PublisherLogo url={i.url} fallback={i.source} />
                </div>
                <p className="digest-summary">{i.summary}</p>
                {i.context && (
                  <p className="digest-summary mt-2 text-[15px]">
                    <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Context</span>
                    {i.context.text}
                    {i.context.slug && (
                      <>
                        {" "}
                        <Link href={`/companies/${i.context.slug}`} className="underline underline-offset-2">
                          {i.context.name}
                        </Link>
                      </>
                    )}
                  </p>
                )}
              </article>
            ))}
            {updates.map((x) => (
              <Update key={x.url} x={x} tag />
            ))}
          </section>
        );
      })}

      {!!d.weekend?.length && (
        <section>
          <h2 className={h2}>Since Friday</h2>
          {d.weekend.map((w) => (
            <div key={w.url} className={`sec-${w.section} digest-item flex items-start justify-between gap-4`}>
              <p className="text-[16px] leading-snug text-[var(--ink-primary)]">
                <span className="sec-headline mono mr-2 text-[10px] tracking-[0.06em] uppercase">{WEEKEND_LABEL[w.section] ?? ""}</span>
                {w.deal && <span className="mono ink-cleantech mr-2 text-[10px] tracking-[0.06em] uppercase">Deal</span>}
                <Out href={w.url}>{w.line}</Out>
              </p>
              <PublisherLogo url={w.url} fallback={w.source} />
            </div>
          ))}
        </section>
      )}
      {!!d.tie?.length && (
        <section>
          <h2 className={h2}>Tie it all together</h2>
          {d.tie.map((p, n) => (
            <p key={n} className="digest-summary mb-4">{p}</p>
          ))}
        </section>
      )}
      {!!d.reads?.length && (
        <section>
          <h2 className={h2}>Worth the read</h2>
          {d.reads.map((r) => (
            <p key={r.url} className="digest-summary mb-3">
              <Out href={r.url}>{r.headline}</Out> <span className="mono text-[10px] uppercase text-[var(--ink-muted)]">{r.source}</span> {r.line}
            </p>
          ))}
        </section>
      )}
      {!!d.learn.length && (
        <section>
          <h2 className={h2}>Learn</h2>
          {d.learn.map((l) => (
            <p key={l.slug} className="digest-summary mb-3">
              <Link href={`/companies/${l.slug}`} className="font-medium text-[var(--ink-primary)] underline underline-offset-2">{l.name}</Link> · {l.line}
            </p>
          ))}
        </section>
      )}
      {!!d.listen.length && (
        <section>
          <h2 className={h2}>{weekly ? "Worth the listen" : "Listen"}</h2>
          {d.listen.map((l) => (
            <p key={l.url} className="digest-summary mb-3">
              <Out href={l.url}>{l.show}: {l.title}</Out> {l.line}
            </p>
          ))}
        </section>
      )}
      {d.warning && <p className="mono mt-8 text-[11px] text-[var(--ink-muted)]">{d.warning}</p>}
    </div>
  );
}
