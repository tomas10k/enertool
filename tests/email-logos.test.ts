import { describe, expect, it } from "vitest";
import { PUBLISHER_WORDMARKS } from "@/config/publisherWordmarks";
import { publisherMarkHtml } from "@/lib/digest/email";

describe("publisher wordmarks in the email", () => {
  it("uses our stored copy (never Brandfetch) inside the web page's 22 by 120 box", () => {
    const html = publisherMarkHtml("https://www.ft.com/content/abc", "FT newsletter");
    expect(PUBLISHER_WORDMARKS["ft.com"]).toBeDefined();
    expect(html).toContain('alt="Financial Times"');
    expect(html).not.toContain("brandfetch");
    const w = Number(html.match(/width="(\d+)"/)![1]);
    const h = Number(html.match(/height="(\d+)"/)![1]);
    expect(w).toBeLessThanOrEqual(120);
    expect(h).toBeLessThanOrEqual(22);
  });
  it("shows the name for a publisher without a wordmark, escaped", () => {
    const html = publisherMarkHtml("https://example.org/<x>", "Feed");
    expect(html).not.toContain("<img");
    expect(html).toContain("example.org");
  });
  it("stores only https links to our Storage bucket", () => {
    for (const m of Object.values(PUBLISHER_WORDMARKS)) expect(m.url).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/public-assets\/publishers\//);
  });
});
