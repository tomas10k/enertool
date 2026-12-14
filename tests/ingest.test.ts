import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { emailAddress, parseMessage, senderMatches } from "@/lib/ingest/gmailParse";
import { canonicalizeUrl, resolveLink } from "@/lib/ingest/links";
import { filterFresh } from "@/lib/ingest/rss";
import { splitNewsletter, splitPlainText } from "@/lib/ingest/splitter";
import { cleanText, contentHash, stripControlChars } from "@/lib/ingest/text";

const fixture = (name: string) => readFileSync(`tests/fixtures/${name}`, "utf8");

describe("splitNewsletter", () => {
  const stories = splitNewsletter(fixture("newsletter-basic.html"));

  it("extracts the editorial stories with headlines", () => {
    const titles = stories.map((s) => s.title);
    expect(titles).toContain("Fervo closes $400 million round to build geothermal plants in Utah");
    expect(titles).toContain("PJM capacity prices hit a record");
    expect(titles).toContain("ECB holds rates steady and signals patience on further cuts");
    expect(stories).toHaveLength(3);
  });

  it("drops footer, unsubscribe, social, view in browser and sponsor blocks", () => {
    const all = JSON.stringify(stories);
    expect(all).not.toMatch(/unsubscribe|preferences|twitter|View in browser|CloudCo|Preheader/i);
  });

  it("keeps an excerpt for context", () => {
    const fervo = stories.find((s) => s.title.startsWith("Fervo"))!;
    expect(fervo.excerpt).toMatch(/Cape Station/);
  });
});

describe("splitPlainText", () => {
  it("turns URL lines into stories titled by the line above", () => {
    const text = "Big grid news today for Texas utilities\nhttps://www.example.com/grid\nMore detail here.\n\nUnsubscribe\nhttps://x.example.com/unsubscribe";
    const stories = splitPlainText(text);
    expect(stories).toEqual([
      { title: "Big grid news today for Texas utilities", url: "https://www.example.com/grid", excerpt: "More detail here. Unsubscribe" },
    ]);
  });
});

describe("links", () => {
  it("canonicalizes URLs and strips tracking parameters", () => {
    expect(canonicalizeUrl("http://WWW.Example.com/a/b/?utm_source=x&id=7&mc_cid=1&fbclid=z#frag")).toBe("https://example.com/a/b?id=7");
    expect(canonicalizeUrl("https://example.com/story/amp")).toBe("https://example.com/story");
    expect(canonicalizeUrl("https://example.com/p?email=me%40x.com&user_id=9")).toBe("https://example.com/p");
    expect(canonicalizeUrl("mailto:a@b.com")).toBeNull();
    expect(canonicalizeUrl("javascript:alert(1)")).toBeNull();
  });

  it("follows tracking redirects to the real article", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("https://click.tracker.com")) return new Response(null, { status: 302, headers: { location: "https://www.example.com/story?utm_campaign=nl" } });
      return new Response(null, { status: 200 });
    });
    const res = await resolveLink("https://click.tracker.com/r/abc", fetchMock);
    expect(res).toEqual({ url: "https://example.com/story", status: "resolved" });
  });

  it("marks links it cannot reach as failed", async () => {
    const res = await resolveLink("https://down.example.com/x", vi.fn(async () => Promise.reject(new Error("ECONNREFUSED"))));
    expect(res.status).toBe("failed");
  });
});

describe("text", () => {
  it("cleans HTML and control characters", () => {
    expect(cleanText("<p>Hello&nbsp;&amp; <b>world</b>\u0000!</p>")).toBe("Hello & world !");
    expect(stripControlChars("a\u0007b")).toBe("a b");
  });
  it("hashes the same story the same way regardless of punctuation and case", () => {
    expect(contentHash("Fervo Raises $400M!", "Big round.")).toBe(contentHash("fervo raises 400m", "big round"));
    expect(contentHash("A", "x")).not.toBe(contentHash("B", "x"));
  });
});

describe("gmail parsing", () => {
  const b64 = (s: string) => Buffer.from(s).toString("base64url");
  it("reads headers and prefers the HTML part", () => {
    const msg = parseMessage(
      {
        headers: [{ name: "From", value: "Heatmap AM <AM@Heatmap.news>" }, { name: "Subject", value: "Today" }],
        parts: [
          { mimeType: "text/plain", body: { data: b64("plain") } },
          { mimeType: "multipart/related", parts: [{ mimeType: "text/html", body: { data: b64("<p>html</p>") } }] },
        ],
      },
      "1763700000000",
    );
    expect(msg.fromAddress).toBe("am@heatmap.news");
    expect(msg.html).toBe("<p>html</p>");
    expect(msg.text).toBe("plain");
    expect(msg.date).toBe(new Date(1763700000000).toISOString());
  });
  it("matches exact addresses and domains (with subdomains)", () => {
    expect(emailAddress("x@y.com")).toBe("x@y.com");
    expect(senderMatches("am@heatmap.news", "am@heatmap.news")).toBe(true);
    expect(senderMatches("am@heatmap.news", "@heatmap.news")).toBe(true);
    expect(senderMatches("news@mail.axios.com", "axios.com")).toBe(true);
    expect(senderMatches("x@notaxios.com", "axios.com")).toBe(false);
    expect(senderMatches("other@heatmap.news", "am@heatmap.news")).toBe(false);
  });
});

describe("filterFresh", () => {
  it("keeps recent and undated items only", () => {
    const now = Date.parse("2026-11-21T12:00:00Z");
    const items = [
      { publishedAt: "2026-11-21T06:00:00Z" },
      { publishedAt: "2026-11-19T06:00:00Z" },
      { publishedAt: null },
    ];
    expect(filterFresh(items, 24, now)).toEqual([items[0], items[2]]);
  });
});

describe("newsletter privacy and junk (found on real Axios and El Periódico emails)", () => {
  it("strips subscriber tokens such as Axios lctg", () => {
    expect(canonicalizeUrl("https://www.axios.com/2026/11/20/grid-story?lctg=6b02139dee0871210d")).toBe("https://axios.com/2026/11/20/grid-story");
  });
  it("drops every query parameter on newsletter links unless the path needs it", () => {
    expect(canonicalizeUrl("https://site.com/news/2026/story?token=abc123&x=1", { strictQuery: true })).toBe("https://site.com/news/2026/story");
    expect(canonicalizeUrl("https://site.com/?p=123&utm_source=nl", { strictQuery: true })).toBe("https://site.com/?p=123");
  });
  it("recognizes welcome and confirmation emails", async () => {
    const { NON_ISSUE_SUBJECT } = await import("@/config/ingest");
    for (const s of ["Welcome to Axios AI+", "El Periódico de la Energía: Confirma tu suscripción", "Confirm your subscription", "Bienvenido a Expansión"]) {
      expect(NON_ISSUE_SUBJECT.test(s)).toBe(true);
    }
    expect(NON_ISSUE_SUBJECT.test("Utilities brace for a winter peak")).toBe(false);
  });
  it("drops referral, whitelisting, signup and preferences blocks", () => {
    const html = `<table>
      <tr><td><p>To ensure the newsletter reaches your inbox, add us to your address book. <a href="https://docs.aweber.com/x">How to</a></p></td></tr>
      <tr><td><p>And finally, help us spread the word with friends and colleagues today. <a href="https://www.axios.com/newsletters/axios-login">Share</a></p></td></tr>
      <tr><td><p>Contact Us Update Preferences Unsubscribe from all Axios newsletters here. <a href="https://www.axios.com/account/subscriptions">Update Preferences</a></p></td></tr>
      <tr><td><h3>Utilities brace for record winter peak demand</h3><p>Grid operators warn of tight reserves. <a href="https://www.axios.com/2026/11/20/winter-peak">Go deeper</a></p></td></tr>
    </table>`;
    expect(splitNewsletter(html).map((s) => s.title)).toEqual(["Utilities brace for record winter peak demand"]);
  });
});

describe("shared senders (one address, many newsletters)", async () => {
  const { includeMatches, senderQuery } = await import("@/lib/ingest/gmailParse");
  it("uses only the listed issues", () => {
    expect(includeMatches('"FT Energy Source" <ft@newsletters.ft.com> Grid buildout stalls', "Energy Source|Moral Money")).toBe(true);
    expect(includeMatches('"FT Business School Insider" <ft@newsletters.ft.com> MBA rankings', "Energy Source|Moral Money")).toBe(false);
    expect(includeMatches("anything", null)).toBe(true);
    expect(includeMatches("anything", " | ")).toBe(true);
  });
  it("builds a Gmail from: clause from sender rules", () => {
    expect(senderQuery(["editors@latitudemedia.com", "@email.axios.com", "email.axios.com", ""])).toBe("from:(editors@latitudemedia.com OR email.axios.com)");
    expect(senderQuery([])).toBeNull();
  });
});

describe("tracking links found on real Latitude emails", async () => {
  const { isTrackerUrl, htmlRedirectTarget } = await import("@/lib/ingest/links");
  it("recognizes email click trackers, but not article hosts", () => {
    expect(isTrackerUrl("https://mail.latitudemedia.com/e3t/Ctc/2P+113/d5d1Dk04/VWY5Qb7q30m2V")).toBe(true);
    expect(isTrackerUrl("https://click.convertkit-mail.com/abc")).toBe(true);
    expect(isTrackerUrl("https://us5.list-manage.com/track/click?u=1")).toBe(true);
    expect(isTrackerUrl("https://volts.substack.com/p/a-real-article")).toBe(false);
    expect(isTrackerUrl("https://www.latitudemedia.com/news/senate-permitting-deal")).toBe(false);
  });
  it("follows meta refresh pages", () => {
    expect(htmlRedirectTarget('<meta http-equiv="refresh" content="0; url=https://example.com/a?x=1&amp;y=2">', "https://t.example.com/r")).toBe("https://example.com/a?x=1&y=2");
  });
  it("follows the no JavaScript fallback link on HubSpot style interstitials", () => {
    const html = `<script>var targetURL = "https://mail.example.com/e3t/x";</script><h4>You're being redirected</h4><p>If you're not redirected in a few seconds, <a href="https://mail.example.com/e3t/Ctc/abc?_ud=1&amp;_jss=0">click here</a></p>`;
    expect(htmlRedirectTarget(html, "https://mail.example.com/e3t/Ctc/abc")).toBe("https://mail.example.com/e3t/Ctc/abc?_ud=1&_jss=0");
  });
  it("never marks a link that stays on a tracker as resolved", async () => {
    const res = await resolveLink("https://mail.latitudemedia.com/e3t/Ctc/abc", vi.fn(async () => new Response("<p>ok</p>", { status: 200, headers: { "content-type": "text/html" } })));
    expect(res.status).toBe("unresolved");
  });
  it("resolves a tracker that answers with a meta refresh", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("e3t")
        ? new Response('<meta http-equiv="refresh" content="0;url=https://www.latitudemedia.com/news/permitting?utm_source=hs">', { status: 200, headers: { "content-type": "text/html" } })
        : new Response("article", { status: 200, headers: { "content-type": "text/html" } }),
    );
    expect(await resolveLink("https://mail.latitudemedia.com/e3t/Ctc/abc", fetchMock)).toEqual({ url: "https://latitudemedia.com/news/permitting", status: "resolved" });
  });
  it("skips mid sentence citation links", () => {
    const html = `<table><tr><td><h3>Senators strike bipartisan permitting deal</h3>
      <p>The bill answers <a href="https://a.example.com/x">voters demanding that politicians</a> act, and <a href="https://b.example.com/y">*The Wall Street Journal</a> reported it first.</p>
      <p><a href="https://www.example.com/permitting-deal">Read the full story</a></p></td></tr></table>`;
    const titles = splitNewsletter(html).map((s) => s.title);
    expect(titles).not.toContain("voters demanding that politicians");
    expect(titles.some((t) => t.includes("Wall Street Journal"))).toBe(false);
    const cited = splitNewsletter(`<table><tr><td><p><strong>*The Wall Street Journal</strong> Google bets on geothermal to power data centers. <a href="https://www.wsj.com/x">Link</a></p></td></tr></table>`);
    expect(cited.map((s) => s.title)).not.toContain("The Wall Street Journal");
  });
  it("skips a lone link mid sentence when its paragraph has other links (old Fervo IPO)", () => {
    const html = `<table><tr><td><p>Quaise struck a <a href="https://example.com/google-ppa">50 megawatt deal with Google</a> last week. Its momentum comes on the heels of its peer <a href="https://www.latitudemedia.com/news/fervo-ipo">Fervo’s nearly $2 billion IPO in the spring</a>. Fervo is ahead in tech maturity, offtake agreements and financing.</p></td></tr></table>`;
    expect(splitNewsletter(html).map((s) => s.url)).not.toContain("https://www.latitudemedia.com/news/fervo-ipo");
    const list = `<table><tr><td><p><a href="https://example.com/a">Utilities ask FERC for data center rules</a> and <a href="https://example.com/b">more</a></p></td></tr></table>`;
    expect(splitNewsletter(list).map((s) => s.title)).toContain("Utilities ask FERC for data center rules");
  });
});
