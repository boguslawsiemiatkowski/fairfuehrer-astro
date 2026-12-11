import { describe, expect, it } from "vitest";
import {
  buildCspHeader,
  extractInlineScriptHashes,
  getSecurityHeaders,
} from "../security-headers";

describe("security-headers", () => {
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

  it("omits 'unsafe-inline' when SHA-256 hashes are passed and omits legacy GA domains", () => {
    const csp = buildCspHeader(false, ["'sha256-abc123='"]);
    expect(csp).toContain("script-src 'self' 'sha256-abc123='");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("googletagmanager.com");
    expect(csp).not.toContain("google-analytics.com");
  });

  it("returns required Observatory security headers for production", () => {
    const headers = getSecurityHeaders(false);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe(
      "same-origin-allow-popups",
    );
    expect(headers["Strict-Transport-Security"]).toContain("max-age=63072000");
  });
});
