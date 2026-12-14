"use client";

import { useState } from "react";

/**
 * Publisher wordmark, top right of a digest story, linking to the article. Plain <img>
 * hotlinked from Brandfetch (their terms: never proxy). If the brand has no wordmark,
 * the publisher's name shows instead.
 */
export function PublisherMark({ src, name, href }: { src: string | null; name: string; href: string | null }) {
  const [failed, setFailed] = useState(false);
  const inner =
    src && !failed ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    ) : (
      <span className="publisher-name">{name}</span>
    );
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" title={`Read at ${name}`} aria-label={`Read at ${name}`} className="publisher-mark">
      {inner}
    </a>
  ) : (
    <span className="publisher-mark" title={name}>
      {inner}
    </span>
  );
}
