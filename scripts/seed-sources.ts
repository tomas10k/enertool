// Seeds the RSS feeds, podcasts and newsletter sources (idempotent, by slug).
// Each feed is fetched live first: working feeds are enabled, failing ones are
// inserted disabled and reported, so Tomas can fix the URL in Admin, Sources.
//
//   npm run seed:sources

import { fetchFeed } from "../src/lib/ingest/rss.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";

type Lang = "en" | "es";
const FEEDS: { slug: string; name: string; url: string; homepage: string; language: Lang; region: string }[] = [
  // Kept from the old tool
  { slug: "canary-media", name: "Canary Media", url: "https://www.canarymedia.com/feed", homepage: "https://www.canarymedia.com", language: "en", region: "US" },
  { slug: "utility-dive", name: "Utility Dive", url: "https://www.utilitydive.com/feeds/news/", homepage: "https://www.utilitydive.com", language: "en", region: "US" },
  { slug: "latitude-media", name: "Latitude Media", url: "https://www.latitudemedia.com/feed", homepage: "https://www.latitudemedia.com", language: "en", region: "US" },
  { slug: "data-center-dynamics", name: "Data Center Dynamics", url: "https://www.datacenterdynamics.com/en/rss/", homepage: "https://www.datacenterdynamics.com", language: "en", region: "Global" },
  { slug: "volts", name: "Volts", url: "https://www.volts.wtf/feed", homepage: "https://www.volts.wtf", language: "en", region: "US" },
  { slug: "open-circuit", name: "Open Circuit", url: "https://feeds.megaphone.fm/opencircuit", homepage: "https://www.latitudemedia.com/podcast/open-circuit", language: "en", region: "US" },
  { slug: "energia-hoy", name: "Energía Hoy", url: "https://energiahoy.com/feed/", homepage: "https://energiahoy.com", language: "es", region: "Mexico" },
  { slug: "nyt-climate", name: "NYT Climate", url: "https://rss.nytimes.com/services/xml/rss/nyt/Climate.xml", homepage: "https://www.nytimes.com/section/climate", language: "en", region: "Global" },
  { slug: "ft-energy", name: "FT Energy", url: "https://www.ft.com/energy?format=rss", homepage: "https://www.ft.com/energy", language: "en", region: "Global" },
  { slug: "federal-reserve", name: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml", homepage: "https://www.federalreserve.gov", language: "en", region: "US" },
  { slug: "ecb", name: "ECB", url: "https://www.ecb.europa.eu/rss/press.html", homepage: "https://www.ecb.europa.eu", language: "en", region: "Europe" },
  { slug: "ft-global-economy", name: "FT Global Economy", url: "https://www.ft.com/global-economy?format=rss", homepage: "https://www.ft.com/global-economy", language: "en", region: "Global" },
  { slug: "wsj-markets", name: "WSJ Markets", url: "https://feeds.a.dj.com/rss/RSSMarketsMain.xml", homepage: "https://www.wsj.com/news/markets", language: "en", region: "US" },
  { slug: "nyt-business", name: "NYT Business", url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml", homepage: "https://www.nytimes.com/section/business", language: "en", region: "US" },
  { slug: "el-pais-economia", name: "El País Economía", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada", homepage: "https://elpais.com/economia/", language: "es", region: "Spain" },
  { slug: "expansion", name: "Expansión", url: "https://e00-expansion.uecdn.es/rss/economia.xml", homepage: "https://www.expansion.com", language: "es", region: "Spain" },
  { slug: "el-financiero", name: "El Financiero", url: "https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/?outputType=xml", homepage: "https://www.elfinanciero.com.mx", language: "es", region: "Mexico" },
  { slug: "politico-europe", name: "Politico Europe", url: "https://www.politico.eu/feed/", homepage: "https://www.politico.eu", language: "en", region: "Europe" },
  // Added in v2 (spec section 4)
  { slug: "banxico", name: "Banxico", url: "https://www.banxico.org.mx/rss/comunicados-prensa.xml", homepage: "https://www.banxico.org.mx", language: "es", region: "Mexico" },
  { slug: "wired", name: "Wired", url: "https://www.wired.com/feed/rss", homepage: "https://www.wired.com", language: "en", region: "Global" },
  { slug: "the-verge", name: "The Verge", url: "https://www.theverge.com/rss/index.xml", homepage: "https://www.theverge.com", language: "en", region: "Global" },
  { slug: "heatmap", name: "Heatmap", url: "https://heatmap.news/feed", homepage: "https://heatmap.news", language: "en", region: "US" },
  { slug: "mit-tech-review-climate", name: "MIT Technology Review · Climate", url: "https://www.technologyreview.com/topic/climate-change/feed", homepage: "https://www.technologyreview.com/topic/climate-change/", language: "en", region: "Global" },
];

// Podcasts for Listen (Phase 2): episodes only, never digest stories. Each verified live on 2026-11-23.
const PODCASTS: typeof FEEDS = [
  { slug: "the-daily", name: "The Daily", url: "https://feeds.simplecast.com/54nAGcIl", homepage: "https://www.nytimes.com/column/the-daily", language: "en", region: "US" },
  { slug: "the-journal", name: "The Journal", url: "https://video-api.wsj.com/podcast/rss/wsj/the-journal", homepage: "https://www.wsj.com/podcasts/the-journal", language: "en", region: "US" },
  { slug: "hard-fork", name: "Hard Fork", url: "https://feeds.simplecast.com/l2i9YnTd", homepage: "https://www.nytimes.com/column/hard-fork", language: "en", region: "Global" },
  { slug: "ezra-klein", name: "The Ezra Klein Show", url: "https://feeds.simplecast.com/82FI35Px", homepage: "https://www.nytimes.com/column/ezra-klein-podcast", language: "en", region: "US" },
  { slug: "catalyst", name: "Catalyst", url: "https://feeds.megaphone.fm/catalyst", homepage: "https://www.latitudemedia.com/podcast/catalyst", language: "en", region: "US" },
  { slug: "el-hilo", name: "El hilo", url: "https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/b9075595-43ce-4bdd-9a4c-b1ea01352a3d/e4eb1040-260e-4556-a9c7-b1ea01352a67/podcast.rss", homepage: "https://elhilo.audio", language: "es", region: "Mexico" },
  { slug: "hoy-en-el-pais", name: "Hoy en EL PAÍS", url: "https://www.omnycontent.com/d/playlist/26708dff-8243-49e4-a5b6-adb700ec9cae/a7906eb0-d14b-4bc1-a048-ae30009a0e51/3ec1b1fa-5520-4b11-b8f2-ae30009a0e77/podcast.rss", homepage: "https://elpais.com/podcasts/hoy-en-el-pais/", language: "es", region: "Spain" },
  { slug: "expansion-daily", name: "Expansión Daily", url: "https://feeds.acast.com/public/shows/6a63e535d198963142abc204", homepage: "https://expansion.mx", language: "es", region: "Mexico" },
];

// Newsletters read from Gmail. include_match narrows shared senders to the issues used.
const EMAILS: { slug: string; name: string; sender: string; include: string | null; homepage: string; language: Lang; region: string }[] = [
  { slug: "wired-newsletters", name: "Wired (Daily, AI Lab)", sender: "wired@newsletters.wired.com", include: "WIRED Daily|WIRED AI Lab", homepage: "https://www.wired.com", language: "en", region: "Global" },
  { slug: "canary-media-newsletter", name: "Canary Media newsletter", sender: "canarymedia.com", include: null, homepage: "https://www.canarymedia.com", language: "en", region: "US" },
];

const env = loadJobEnv();
const db = serviceClient(env);

const all = [...FEEDS, ...PODCASTS, ...EMAILS];
const { data: existing } = await db.from("sources").select("slug").in("slug", all.map((f) => f.slug));
const known = new Set((existing ?? []).map((r: { slug: string }) => r.slug));

for (const e of EMAILS.filter((x) => !known.has(x.slug))) {
  const { error } = await db.from("sources").insert({
    slug: e.slug, name: e.name, kind: "email", sender_match: e.sender, include_match: e.include, homepage: e.homepage, language: e.language, default_region: e.region, enabled: true,
  });
  console.log(`[seed] ${e.slug.padEnd(26)} ${error ? `INSERT FAILED ${error.message}` : "enabled (email)"}`);
}

for (const f of [...FEEDS, ...PODCASTS]) {
  if (known.has(f.slug)) {
    console.log(`[seed] ${f.slug.padEnd(26)} exists, left unchanged`);
    continue;
  }
  const res = await fetchFeed({ id: "check", name: f.name, url: f.url, language: f.language });
  const works = !res.error && res.items.length > 0;
  const { error } = await db.from("sources").insert({
    slug: f.slug, name: f.name, kind: "rss", url: f.url, homepage: f.homepage, language: f.language, default_region: f.region, enabled: works,
    is_podcast: PODCASTS.includes(f),
  });
  console.log(`[seed] ${f.slug.padEnd(26)} ${error ? `INSERT FAILED ${error.message}` : works ? `enabled (${res.items.length} items)` : `DISABLED: ${res.error ?? "no items"}`}`);
}

process.exit(0);
