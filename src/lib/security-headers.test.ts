import { describe, expect, it } from "vitest";
import { buildCspHeader, extractInlineScriptHashes } from "./security-headers";

describe("security-headers CSP SHA-256", () => {
  it("computes SHA-256 hashes only for executable inline scripts", async () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">{"@type":"Organization"}</script>
          <script src="/_astro/app.js" type="module"></script>
          <script>console.log("hello")</script>
          <script type="module">console.log("hello")</script>
        </head>
      </html>
    `;

    const hashes = await extractInlineScriptHashes(html);
    expect(hashes).toHaveLength(1);
    expect(hashes[0]).toMatch(/^'sha256-[A-Za-z0-9+/=]+'$/);
  });

  it("omits 'unsafe-inline' and legacy Google Analytics domains from production script-src", () => {
    const csp = buildCspHeader(false, ["'sha256-abc123='"]);
    expect(csp).toContain("script-src 'self' 'sha256-abc123='");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("googletagmanager.com");
    expect(csp).not.toContain("google-analytics.com");
  });
});
