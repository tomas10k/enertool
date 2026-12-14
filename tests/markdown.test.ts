import { describe, expect, it } from "vitest";
import { markdownToHtml } from "@/lib/markdown";

describe("markdownToHtml", () => {
  it("renders headings, lists, emphasis and links", () => {
    const html = markdownToHtml("## Energy\n- **Fervo** raised [Source](https://example.com/a)\n\nPlain *text*.");
    expect(html).toContain("<h2>Energy</h2>");
    expect(html).toContain("<li><strong>Fervo</strong> raised <a href=\"https://example.com/a\"");
    expect(html).toContain("<p>Plain <em>text</em>.</p>");
  });

  it("escapes raw HTML from untrusted text", () => {
    const html = markdownToHtml("Hello <script>alert(1)</script> <img src=x onerror=alert(1)>");
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain("&lt;script&gt;");
  });

  it("does not let a link URL break out of the href attribute", () => {
    const html = markdownToHtml('[x](https://evil.example/"onmouseover="alert(1))');
    expect(html).not.toMatch(/"onmouseover="/);
    expect(html).toContain("&quot;onmouseover=&quot;");
  });

  it("renders only http(s) links", () => {
    const html = markdownToHtml("[click](javascript:alert(1))");
    expect(html).not.toContain("<a");
  });

  it("uses inline styles in email mode", () => {
    expect(markdownToHtml("## Macro", "email")).toMatch(/<h2 style="font-family:Georgia/);
  });
});

describe("plainText", () => {
  it("strips bold markers, section tags and links from a digest lede", async () => {
    const { plainText } = await import("@/lib/format");
    expect(plainText("**{macro}The Fed raised rates**, then **stocks fell** [FT](https://ft.com/x).")).toBe("The Fed raised rates, then stocks fell FT.");
  });
});
