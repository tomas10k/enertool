// Publisher wordmarks for the email. Brandfetch can't be used there (its hotlinks need
// the browser's Referer and its terms forbid re-hosting), so the email uses free logo
// files from Wikimedia Commons (each outlet's Wikidata "logo image"), stored as PNG in
// Storage (public-assets/publishers/<domain>.png). Writes src/config/publisherWordmarks.ts.
//
//   npm run logos:publishers                    every known publisher missing a wordmark
//   npm run logos:publishers -- --all           refetch every one
//   npm run logos:publishers -- --only ft.com   one publisher (with --file "X.svg" to pick the Commons file)
//   npm run logos:publishers -- --local <dir>   upload logos you supply, named <domain>.png (PNG, about
//                                               88px tall, dark on transparent); they replace any Commons file
//
// Review the PNGs after a run (dark wordmark on a light background); drop a bad one
// from the manifest and the email shows the publisher's name instead.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { PUBLISHERS } from "../src/lib/digest/publisher.ts";
import { PUBLISHER_WORDMARKS, type Wordmark } from "../src/config/publisherWordmarks.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) if (!env[k]) throw new Error(`Missing ${k}`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL!, env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const opt = (n: string) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : undefined);
const only = opt("only");
const pinnedFile = opt("file");
const all = args.includes("--all");

/** Rendered at 2x the email's 22px height. */
const PX_HEIGHT = 88;
const UA = { "User-Agent": "logo-sync/1.0 (publisher attribution wordmarks)" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Wikimedia rate limits bursts: wait between calls and back off on 429. */
async function get(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    await sleep(1200);
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 || attempt === 4) {
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r;
    }
    const wait = Number(r.headers.get("retry-after")) || 20 * (attempt + 1);
    console.log(`[logos]   rate limited; waiting ${wait}s`);
    await sleep(wait * 1000);
  }
}
const getJson = async (url: string) => (await get(url)).json();

/**
 * Commons files picked by hand where Wikidata's logo is not a horizontal dark wordmark
 * on a transparent background.
 */
const FILES: Record<string, string> = {
  "ft.com": "Financial Times corporate logo 2026.svg",
  "semafor.com": "Semafor text logo.svg",
};

/** Logos unreadable at 22px (emblems, stacked or boxed with a tagline): the email shows the name. */
const SKIP = new Set(["elfinanciero.com.mx", "ecb.europa.eu", "banxico.org.mx", "technologyreview.com"]);

/** Search names that find the outlet on Wikidata better than the display name. */
const SEARCH: Record<string, string> = { "bloomberg.com": "Bloomberg News", "bbc.com": "BBC News", "bbc.co.uk": "BBC News", "apnews.com": "Associated Press", "spglobal.com": "S&P Global" };

async function wikidataLogo(domain: string, name: string): Promise<string | null> {
  const s = await getJson(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=6&search=${encodeURIComponent(SEARCH[domain] ?? name)}`);
  for (const e of s.search ?? []) {
    const ent = await getJson(`https://www.wikidata.org/wiki/Special:EntityData/${e.id}.json`);
    const claims = ent.entities[e.id]?.claims ?? {};
    const sites: string[] = (claims.P856 ?? []).map((x: { mainsnak: { datavalue?: { value: string } } }) => x.mainsnak.datavalue?.value ?? "");
    if (!sites.some((u) => new RegExp(`(^|[/.])${domain.replace(/\./g, "\\.")}(/|$)`).test(u))) continue;
    type Claim = { rank: string; mainsnak: { datavalue?: { value: string } } };
    const logos = ((claims.P154 ?? []) as Claim[])
      .filter((x) => x.rank !== "deprecated" && x.mainsnak.datavalue)
      .sort((a, b) => Number(b.rank === "preferred") - Number(a.rank === "preferred"))
      .map((x) => x.mainsnak.datavalue!.value)
      .filter((f) => !/white|negative|inverted|reverse/i.test(f));
    if (logos[0]) return logos[0];
  }
  return null;
}

async function commonsPng(file: string) {
  const q = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlheight=${PX_HEIGHT}&iiurlwidth=1600&titles=${encodeURIComponent(`File:${file}`)}`);
  const page = Object.values(q.query.pages)[0] as { imageinfo?: { thumburl: string; thumbwidth: number; thumbheight: number; descriptionurl: string; extmetadata?: { LicenseShortName?: { value: string } } }[] };
  const info = page.imageinfo?.[0];
  if (!info) throw new Error(`no file ${file}`);
  const r = await get(info.thumburl);
  const type = r.headers.get("content-type") ?? "";
  if (type !== "image/png") throw new Error(`expected PNG, got ${type}`);
  return { bytes: new Uint8Array(await r.arrayBuffer()), w: info.thumbwidth, h: info.thumbheight, page: info.descriptionurl, license: info.extmetadata?.LicenseShortName?.value ?? "unknown" };
}

const manifest: Record<string, Wordmark> = { ...PUBLISHER_WORDMARKS };

async function store(domain: string, bytes: Uint8Array): Promise<string> {
  const path = `publishers/${domain}.png`;
  const { error } = await db.storage.from("public-assets").upload(path, bytes, { contentType: "image/png", upsert: true, cacheControl: "604800" });
  if (error) throw new Error(error.message);
  const v = createHash("sha256").update(bytes).digest("hex").slice(0, 8);
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/public-assets/${path}?v=${v}`;
}

// Supplied logos: <domain>.png files, checked to be real PNGs of a known publisher.
const localDir = opt("local");
const local = localDir
  ? readdirSync(localDir)
      .filter((f) => f.endsWith(".png"))
      .map((f) => ({ domain: f.slice(0, -4), bytes: new Uint8Array(readFileSync(`${localDir}/${f}`)) }))
  : [];
for (const { domain, bytes } of local) {
  const isPng = bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!(domain in PUBLISHERS)) console.log(`[logos] ${domain.padEnd(28)} skipped: not a known publisher domain`);
  else if (!isPng) console.log(`[logos] ${domain.padEnd(28)} skipped: not a PNG file (convert it first)`);
  else {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const w = view.getUint32(16);
    const h = view.getUint32(20);
    manifest[domain] = { url: await store(domain, bytes), w, h, source: "supplied by the owner", license: "owner supplied" };
    console.log(`[logos] ${domain.padEnd(28)} ${w}x${h} supplied`);
  }
}

// Commons: never refetch a supplied logo; SKIP covers emblems unreadable at email size.
const supplied = (d: string) => manifest[d]?.license === "owner supplied";
const targets = localDir ? [] : Object.entries(PUBLISHERS).filter(([d]) => !supplied(d) && (only ? d === only : !SKIP.has(d) && (all || !manifest[d])));
if (only && !localDir && !targets.length) throw new Error(`${only} is not a known publisher (src/lib/digest/publisher.ts)`);

for (const [domain, name] of targets) {
  try {
    const file = pinnedFile ?? FILES[domain] ?? (await wikidataLogo(domain, name));
    if (!file) {
      console.log(`[logos] ${domain.padEnd(28)} no logo on Wikidata; the email shows the name`);
      continue;
    }
    const png = await commonsPng(file);
    manifest[domain] = { url: await store(domain, png.bytes), w: png.w, h: png.h, source: png.page, license: png.license };
    if (env.LOGO_PREVIEW_DIR) writeFileSync(`${env.LOGO_PREVIEW_DIR}/${domain}.png`, png.bytes); // for review
    console.log(`[logos] ${domain.padEnd(28)} ${png.w}x${png.h} ${png.license}  ${file}`);
  } catch (e) {
    console.log(`[logos] ${domain.padEnd(28)} failed: ${(e as Error).message}`);
  }
}

const out = "src/config/publisherWordmarks.ts";
const head = readFileSync(out, "utf8").split("// <generated>")[0];
const body = Object.keys(manifest)
  .sort()
  .map((d) => `  ${JSON.stringify(d)}: ${JSON.stringify(manifest[d])},`)
  .join("\n");
writeFileSync(out, `${head}// <generated>\nexport const PUBLISHER_WORDMARKS: Record<string, Wordmark> = {\n${body}\n};\n`);
console.log(`[logos] ${Object.keys(manifest).length} wordmarks in ${out}`);
