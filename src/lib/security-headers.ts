// src/lib/security-headers.ts
// Nagłówki bezpieczeństwa HTTP wymagane przez audyt Mozilla Observatory (cel: A+).
// Polityka CSP obejmuje usługi używane w FairFührer:
// Directus, Supabase, Mapbox GL JS v3, Mux, PayPal, Cloudflare Turnstile, Cloudflare Zaraz (edge GA4).
// Brak 'unsafe-inline' w script-src na produkcji — dozwolone są wyłącznie dokładne hashe SHA-256
// skryptów inline wygenerowanych przez Astro (np. bootstrap <astro-island>).

const NON_EXECUTABLE_SCRIPT_TYPES = new Set([
  "application/ld+json",
  "application/json",
  "importmap",
  "speculationrules",
  "text/plain",
]);

const SCRIPT_TAG_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const SRC_ATTR_RE = /\bsrc\s*=/i;
const TYPE_ATTR_RE = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Oblicza unikalne hashe SHA-256 (`'sha256-...'`) dla wszystkich wykonywalnych
 * skryptów inline w wyrenderowanym HTML (pomijając <script src=...> oraz JSON-LD).
 */
export async function extractInlineScriptHashes(
  html: string,
): Promise<string[]> {
  const contents = new Set<string>();
  SCRIPT_TAG_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = SCRIPT_TAG_RE.exec(html)) !== null) {
    const attrs = match[1] ?? "";
    const body = match[2] ?? "";

    if (!body || SRC_ATTR_RE.test(attrs)) continue;

    const typeMatch = TYPE_ATTR_RE.exec(attrs);
    const scriptType = (
      typeMatch?.[1] ??
      typeMatch?.[2] ??
      typeMatch?.[3] ??
      ""
    )
      .trim()
      .toLowerCase();

    if (scriptType && NON_EXECUTABLE_SCRIPT_TYPES.has(scriptType)) {
      continue;
    }

    contents.add(body);
  }

  if (contents.size === 0) return [];

  const encoder = new TextEncoder();
  const hashes = await Promise.all(
    [...contents].map(async (content) => {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(content),
      );
      return `'sha256-${toBase64(new Uint8Array(digest))}'`;
    }),
  );

  return hashes;
}

export function buildCspHeader(
  isDev: boolean,
  scriptHashes: string[] = [],
): string {
  const scriptSources = [
    "'self'",
    ...(scriptHashes.length > 0 && !isDev ? scriptHashes : ["'unsafe-inline'"]),
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://challenges.cloudflare.com",
    "https://static.cloudflareinsights.com",
  ].join(" ");

  const directives = [
    "default-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "manifest-src 'self'",
    `script-src ${scriptSources}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://cms.fairfuehrer.guide https://*.supabase.co https://*.mapbox.com https://image.mux.com",
    "media-src 'self' data: blob: https://cms.fairfuehrer.guide https://*.supabase.co https://stream.mux.com https://*.mux.com https://*.edgemv.mux.com",
    "font-src 'self' data:",
    "connect-src 'self' https://cms.fairfuehrer.guide https://*.supabase.co wss://*.supabase.co https://*.tiles.mapbox.com https://api.mapbox.com https://events.mapbox.com https://*.mux.com https://*.litix.io https://challenges.cloudflare.com https://cloudflareinsights.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    ...(!isDev ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

export function getSecurityHeaders(
  isDev: boolean,
  scriptHashes: string[] = [],
): Record<string, string> {
  return {
    "Content-Security-Policy": buildCspHeader(isDev, scriptHashes),
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(self), interest-cohort=()",
    // "same-origin-allow-popups" przechodzi Mozilla Observatory i pozwala na
    // komunikację z oknem popup płatności PayPal (window.opener).
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };
}
